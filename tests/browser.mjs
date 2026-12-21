/**
 * Run only against a disposable, seeded local HA installation.
 * Optional Playwright dependency is installed into your test environment, not loaded by HA.
 * Create a local authenticated Playwright storage state via normal sign-in; never commit it.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { resolve, sep } from "node:path";
const root=resolve(".local"), state=resolve(process.env.HARBORLINE_STORAGE ?? ".local/playwright.json");
assert.ok(state.startsWith(root+sep), "Keep storage state in .local");
const origin=new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "http://127.0.0.1:8123");
assert.ok(["127.0.0.1","localhost","[::1]"].includes(origin.hostname), "Use an isolated loopback instance");
const route=process.env.HARBORLINE_TEST_ROUTE ?? "lovelace-harborline";
assert.match(route,/^[a-z0-9-]+$/);
const p=resolve(".local/render-proof");
await mkdir(p,{recursive:true});
const browser=await chromium.launch();
const checks={
 home: "harborline-ui-home-calendar",
 security: "harborline-ui-security-alarm-panel",
 weather: "harborline-weather-feature",
 appliances: "harborline-appliance-cycle-card",
};
try{
 for(const [width,colorScheme] of [[390,"dark"],[390,"light"],[1366,"dark"],[1366,"light"]]){
  const context=await browser.newContext({storageState:state,viewport:{width,height:900},colorScheme,hasTouch:width===390,isMobile:width===390});
  // All public network is disabled in this fixture. Use local font/media stand-ins for deeper visual comparison.
  await context.route("**/*",r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());
  const page=await context.newPage();page.setDefaultTimeout(14000);
  const errors=[];page.on("pageerror",err=>errors.push(err.message));
  for(const [view,selector] of Object.entries(checks)){
   await page.goto(new URL(`/${route}/${view}`,origin).href);
   await page.locator(selector).first().waitFor({state:"visible"});
   const proof=`${view}-${width}-${colorScheme}`;
   await page.screenshot({path:resolve(p,proof+".png"),animations:"disabled"});
   const dialogs=view==="home"?["View calendar"]:view==="security"?["Open security activity"]:view==="appliances"?
    ["Open Demo washer details","Open Demo dryer details","Open Demo dishwasher details"]:[];
   for(const name of dialogs){
    await page.getByRole("button",{name,exact:true}).first().click();
    const dialog=page.getByRole("dialog").first();
    await dialog.waitFor({state:"visible"});
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+2),`${proof} ${name}: overflow`);
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
   }
   console.log("PASS",proof);
  }
  assert.deepEqual(errors,[]);await context.close();
 }
}finally{await browser.close();}
