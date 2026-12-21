import assert from "node:assert/strict";
globalThis.HTMLElement = class {};
const elements = new Map();
globalThis.customElements = {get: id => elements.get(id), define: (id, ctor) => elements.set(id,ctor)};
globalThis.window = {};
const {sheetControls,countdownFraction} = await import("../src/features/appliances.mjs");
const unit="sensor.harborline_example_washer", phase="sensor.harborline_example_phase";
const control={course:"select.harborline_example_course",start:"button.harborline_example_start",pause:"button.harborline_example_pause"};
const c={entity:unit,phase_entity:phase,kind:"washer",controls:control};
const h={
 [unit]:{state:"on",attributes:{remote_start:"on"}},[phase]:{state:"idle"},
 [control.course]:{state:"Normal",attributes:{options:["Normal","Delicates"]}},
 [control.start]:{state:"unknown"},[control.pause]:{state:"unknown"},
 "switch.harborline_example_wrong":{state:"on"}
};
assert.equal(sheetControls(c,{mode:"idle"},h).target,control.start);
assert.equal(sheetControls(c,{mode:"paused"},h).action,"Resume cycle");
assert.deepEqual(sheetControls(c,{mode:"delayed"},h),{});
assert.deepEqual(sheetControls(c,{mode:"finished"},h),{});
assert.deepEqual(sheetControls({...c,controls:undefined},{mode:"idle"},h),{});
assert.deepEqual(sheetControls({...c,kind:"dishwasher"},{mode:"idle"},h),{});
h[phase].state="washing";assert.equal(sheetControls(c,{mode:"running"},h).target,control.pause);
assert.deepEqual(sheetControls({...c,controls:{...control,pause:"switch.harborline_example_wrong"}},{mode:"running"},h),{});
h[control.pause].state="unavailable";assert.deepEqual(sheetControls(c,{mode:"running"},h),{});
h[phase].state="idle";h[unit].attributes.remote_start="off";assert.deepEqual(sheetControls(c,{mode:"idle"},h),{});
assert.equal(countdownFraction(20,40),500);
console.log("PASS: safe appliance binding guards and countdown");
const proto=customElements.get("harborline-appliance-cycle-card").prototype;
const dishwasherFixture={config:{kind:"dishwasher",entity:"sensor.harborline_example_dishwasher"},_hass:{states:{}},sheet:{}};
for(const mode of ["off","idle","unavailable","running","finished"]){
 assert.doesNotThrow(()=>proto.phaseInfo.call(dishwasherFixture,{mode}),mode);
}
console.log("PASS: dishwasher drawer tolerates missing optional run-history fields");
