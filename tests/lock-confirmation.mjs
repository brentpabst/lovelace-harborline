import assert from "node:assert/strict";
import { registerSecurityCard } from "../src/features/home-security.mjs";
const cards=new Map();
globalThis.customElements={get:key=>cards.get(key),define:(key,value)=>cards.set(key,value)};
globalThis.window={};
class FakeCard {
  constructor(){this.dialog={open:false,addEventListener(){}};}
  update(){}
  syncDialog(){}
  entity(id){return this.hass.states[id];}
  open(view){this.returnAction=view;this.dialog.open=true;}
}
registerSecurityCard({Base:FakeCard,html:String,entityId:(id,domain)=>typeof id==='string'&&id.startsWith(domain+'.')});
const c=new (cards.get('harborline-ui-home-security'))();
const id='lock.harborline_example_lock';
c.dialog={open:false};
c.cfg={groups:{locks:[{entity:id}]}};
const writes=[];
c.hass={states:{[id]:{state:'unlocked',attributes:{}}},callService:async(...x)=>writes.push(x)};
await c.submitControl('lock');
assert.equal(writes.length,0);
c.activate('security-lock:'+id);
assert.equal(c.returnAction,'security-lock-confirm');
assert.equal(writes.length,0);
await c.submitControl('lock');
assert.equal(writes.length,1);
assert.equal(writes[0][0],'lock');
assert.equal(writes[0][1],'lock');
assert.equal(writes[0][3].entity_id,id);
c.cfg.read_only=true;
c.dialog.open=false;
c.activate('security-lock:'+id);
assert.equal(c.dialog.open,false);
assert.equal(writes.length,1);
console.log('PASS: explicit confirmation and read-only guard, with mock hardware only');
