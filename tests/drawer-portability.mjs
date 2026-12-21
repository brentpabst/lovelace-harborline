import assert from "node:assert/strict";
import { drawer } from "../dist/ui/chrome.mjs";
import { attachHarborlineCardType } from "../dist/ui/drawers.mjs";

for(const path of ["/lovelace-harborline/home","/ordinary-dashboard/overview"]){
  globalThis.location={pathname:path};
  const roles=new Set(), attrs=new Set(), children=[];
  const shadow={host:{isConnected:true,setAttribute:k=>attrs.add(k)},
    append:k=>children.push(k),querySelector:()=>null};
  globalThis.document={
    createElement:()=>({dataset:{},append(){},setAttribute(){}}),
    getElementById:()=>true
  };
  const el={classList:{toggle:(key,on)=>on?roles.add(key):roles.delete(key)},
    dataset:{},getRootNode:()=>shadow,querySelector:()=>null,prepend:n=>children.push(n)};
  attachHarborlineCardType(shadow);
  assert.ok(attrs.has("data-harborline-card-type"));
  drawer(el,true,false,()=>true);
  assert.ok(roles.has("harborline-detail-drawer"));
  assert.equal(el.dataset.harborlinePalette,"light");
  assert.equal(children.filter(x=>x.className==="harborline-drawer-top").length,1);
  drawer(el,false,false,()=>true);
  assert.ok(!roles.has("harborline-detail-drawer"));
}
console.log("PASS: shared drawer behavior is independent of the dashboard route");
