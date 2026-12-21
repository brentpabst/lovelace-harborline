/** Browser smoke test with fictional HA state and view-scoped theme variables. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const dist = resolve("dist");
const server = createServer(async (req,res)=>{
  const {pathname:p}=new URL(req.url,"http://localhost");
  if(!p.startsWith("/dist/")){
    return res.end('<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="/dist/harborline.js"></script>');
  }
  const f=resolve(".",p.slice(1));
  if(!f.startsWith(dist+sep)){res.writeHead(404);return res.end();}
  try{
    res.setHeader("Content-Type",extname(f)===".css"?"text/css":"text/javascript");
    res.end(await readFile(f));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const root="http://127.0.0.1:"+server.address().port;
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.HARBORLINE_CHROMIUM || undefined});
  for(const route of ["lovelace-harborline","ordinary-dashboard"]){
    for(const [width,dark,palette,color] of [
      [390,false,"default","#ffffff"],[1366,true,"default","#202020"],
      [390,true,"other","#282130"],[1366,false,"other","#e7efe8"],
      [390,false,"harborline","#fffdfa"],[1366,true,"harborline","#1b283a"]
    ]){
      const page=await browser.newPage({viewport:{width,height:850},colorScheme:dark?"dark":"light"});
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",r=>r.request().url().startsWith(root+"/")?r.continue():r.abort());
      await page.goto(root+"/"+route+"/home");
      await page.evaluate(async ({dark,color,palette})=>{
        const view=document.querySelector("main");
        for(const [k,v] of Object.entries({
          "--ha-card-background":color,"--primary-text-color":dark?"#eeeeee":"#181818",
          "--secondary-text-color":dark?"#bbbbbb":"#444444","--ha-card-border-radius":"17px",
          "--primary-color":dark?"#b9d3f9":"#203a60"
        }))view.style.setProperty(k,v);
        if(palette==="harborline") view.style.setProperty("--harborline-radius-card","22px");
        const hass={states:{},themes:{darkMode:dark},config:{time_zone:"UTC",unit_system:{temperature:"°C"}},
          locale:{language:"en"},callApi:async()=>[]};
        for(const [type,config] of [
          ["harborline-ui-home-calendar",{entity:"calendar.harborline_example_events"}],
          ["harborline-appliance-cycle-card",{kind:"washer",title:"Demo washer",entity:"sensor.harborline_example_washer"}]
        ]){
          await customElements.whenDefined(type);
          const card=document.createElement(type);
          card.setConfig(config);card.hass=hass;view.append(card);
        }
      },{dark,color,palette});
      for(const [label,name] of [["View calendar",/Calendar|Upcoming/i],["Open Demo washer details",/Demo washer/i]]){
        await page.getByRole("button",{name:label,exact:true}).click();
        const dialog=page.getByRole("dialog");
        await dialog.waitFor({state:"visible"});
        const v=await dialog.evaluate(d=>({
          style:d.classList.contains("harborline-detail-drawer")||d.classList.contains("harborline-appliance-sheet"),
          color:getComputedStyle(d).backgroundColor,
          overflow:d.scrollWidth-d.clientWidth
        }));
        assert.ok(v.style,route+" "+label);
        const rgb="rgb("+color.slice(1).match(/../g).map(x=>parseInt(x,16)).join(", ")+")";
        assert.equal(v.color,rgb,route+" "+palette+" "+label);
        assert.ok(v.overflow<=2,route+" "+label+" overflow");
        await page.keyboard.press("Escape");
        await dialog.waitFor({state:"hidden"});
      }
      assert.deepEqual(errors,[]);
      await page.close();
      console.log("PASS",route,palette,dark?"dark":"light",width);
    }
  }
}finally{await browser?.close();server.close();}
