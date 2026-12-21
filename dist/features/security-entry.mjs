import { choiceButton } from "../ui/chrome.mjs";
/* Harborline Security page only. The Home security card and its controls are untouched. */
await customElements.whenDefined('harborline-ui-home-security');
const SecurityBase=customElements.get('harborline-ui-home-security');
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const valid=(id,domain)=>typeof id==='string'&&new RegExp('^'+domain+'\\.[a-z0-9_]+$').test(id);
const icon=name=>'<ha-icon icon="mdi:'+name+'" aria-hidden="true"></ha-icon>';
const configured=(c,key)=>(Array.isArray(c?.groups?.[key])?c.groups[key]:[]).map(item=>typeof item==='string'?{entity:item}:item);
const filters=['attention','doors','locks','windows','all'];
const filterNames={doors:'Doors',locks:'Locks',windows:'Windows',all:'All',attention:'Needs attention'};
const groupIcons={locks:'lock-outline',doors:'door-closed',windows:'window-closed-variant'};
const closed={text:'Closed',rank:4,tone:'good',closed:true};
const locked={text:'Locked',rank:4,tone:'good'};
const unknown={text:'Unavailable',rank:2,tone:'caution',unknown:true};
const open={text:'Open',rank:0,tone:'alert',open:true};
const unlocked={text:'Unlocked',rank:1,tone:'caution'};
const jammed={text:'Jammed',rank:0,tone:'alert'};
const transitions={
  opening:{text:'Opening',rank:3,tone:'caution',unknown:true},
  closing:{text:'Closing',rank:3,tone:'caution',unknown:true},
  locking:{text:'Locking',rank:3,tone:'caution'},
  unlocking:{text:'Unlocking',rank:3,tone:'caution'},
};
function health(owner,item){
  const checks=Array.isArray(item?.health)?item.health:[];
  const states=checks.map(id=>valid(id,'binary_sensor')?owner.state(id):null);
  if(states.includes('on'))return {text:'Sensor trouble',rank:2,tone:'caution'};
  if(states.some(s=>s!=='off'))return {text:'Sensor check unavailable',rank:2,tone:'caution'};
  return null;
}
function contactState(owner,id){
  const s=owner.state(id);
  if(valid(id,'binary_sensor'))return s==='on'?open:s==='off'?closed:unknown;
  return s==='open'?open:s==='closed'?closed:s==='opening'?transitions.opening:s==='closing'?transitions.closing:unknown;
}
function lockState(owner,id){
  const s=owner.state(id);
  return s==='locked'?locked:s==='unlocked'?unlocked:s==='jammed'?jammed:s==='locking'?transitions.locking:s==='unlocking'?transitions.unlocking:unknown;
}
function statusFlags(owner,item,id,group){
  const flags=[];
  if(group==='doors'&&valid(id,'cover')&&item.obstruction!=null){
    const state=valid(item.obstruction,'binary_sensor')?owner.state(item.obstruction):null;
    if(state==='on')flags.push({text:'Obstruction detected',rank:0,tone:'alert'});
    else if(state!=='off')flags.push({text:'Obstruction check unavailable',rank:2,tone:'caution'});
  }
  const trouble=health(owner,item);
  if(trouble)flags.push(trouble);
  return flags;
}
function readGroup(owner,group){
  return configured(owner.cfg,group).flatMap((item,index)=>{
    const id=item?.entity;
    if(group==='locks'?!valid(id,'lock'):!(valid(id,'binary_sensor')||(group==='doors'&&valid(id,'cover'))))return [];
    const device=owner.entity(id);
    const reading=group==='locks'?lockState(owner,id):contactState(owner,id);
    const flags=statusFlags(owner,item,id,group);
    const worst=[reading,...flags].reduce((a,b)=>a.rank<=b.rank?a:b);
    return [{
      id,group,index,
      icon:valid(id,'cover')?'garage-variant':groupIcons[group],
      name:item.name||device?.attributes?.friendly_name||id,
      reading,flags,rank:worst.rank,tone:worst.tone,
      status:reading.text,note:flags.map(x=>x.text).join(' · '),pairedLock:item.lock
    }];
  });
}
function entryCounts(rows){
  return {
    open:rows.filter(row=>row.reading.open).length,
    check:rows.filter(row=>!row.reading.open&&(row.reading.unknown||row.flags.length)).length,
  };
}
function detailCounts(rows){
  const {open,check}=entryCounts(rows);
  if(!rows.length)return {label:'Not monitored',tone:'quiet'};
  const label=[open?open+' open':'',check?check+' to verify':''].filter(Boolean).join(' · ');
  return {label:label||'All closed',tone:open?'alert':check?'caution':'good'};
}
function press(key,label,css,extra=''){
  return '<button type="button" class="'+css+'" data-action="'+h(key)+'"'+extra+'>'+h(label)+'</button>';
}
const section=(card,title,style,body)=>'<section class="card entry-security-card '+style+'" aria-label="'+h(title)+'">'+
  card.cardHeader({title,kind:'eyebrow'})+body+'</section>';

class NavySecurityAlarmPanel extends SecurityBase {
  static stylesheet="data:text/css;base64,LyogU2VjdXJpdHkgb3ZlcnZpZXcgY2FyZHM6IHNjb3BlZCB0byB0aGVpciBvd24gU2hhZG93IERPTSwgcmV1c2UgdGhlIE5hdnkgSG9tZSB0aGVtZS4gKi8KOmhvc3QgewogIC0tZW50cnktZ3JlZW46ICMxNDY3NTQ7CiAgLS1lbnRyeS1hbWJlcjogIzgwNTYwMDsKICAtLWVudHJ5LXJlZDogI2E2MmU0MzsKICAtLWVudHJ5LW5vdGU6IHZhcigtLWhhcmJvcmxpbmUtdWktbXV0ZWQsIHZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKSk7CiAgLS1lbnRyeS1hY2NlbnQ6IHZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50LCB2YXIoLS1wcmltYXJ5LWNvbG9yKSk7CiAgLS1lbnRyeS1zdHJva2U6IHZhcigtLWhhcmJvcmxpbmUtdWktbGluZSwgdmFyKC0tZGl2aWRlci1jb2xvcikpOwogIC0tZW50cnktdGludDogdmFyKC0taGFyYm9ybGluZS11aS10aW50LCB2YXIoLS1zZWNvbmRhcnktYmFja2dyb3VuZC1jb2xvcikpOwp9Cjpob3N0KFtoYXJib3JsaW5lLXVpLWRhcmtdKSB7CiAgLS1lbnRyeS1ncmVlbjogIzhjZGJjMjsKICAtLWVudHJ5LWFtYmVyOiAjZmZkNDhhOwogIC0tZW50cnktcmVkOiAjZmY5ZWFjOwp9Ci5lbnRyeS10b25lLS1nb29kIHsgY29sb3I6IHZhcigtLWVudHJ5LWdyZWVuKTsgfQouZW50cnktdG9uZS0tY2F1dGlvbiB7IGNvbG9yOiB2YXIoLS1lbnRyeS1hbWJlcik7IH0KLmVudHJ5LXRvbmUtLWFsZXJ0IHsgY29sb3I6IHZhcigtLWVudHJ5LXJlZCk7IH0KLmVudHJ5LXRvbmUtLXF1aWV0IHsgY29sb3I6IHZhcigtLWVudHJ5LW5vdGUpOyB9Ci5lbnRyeS1zZWN1cml0eS1jYXJkIHsKICB3aWR0aDogMTAwJTsKICBwYWRkaW5nOiAxNnB4IDE4cHg7CiAgY29sb3I6IHZhcigtLWhhcmJvcmxpbmUtdWktaW5rLCB2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpKTsKICBmb250LWZhbWlseTogdmFyKC0taGFyYm9ybGluZS11aS1mb250LXVpLCBMYXRvLCBzeXN0ZW0tdWksIHNhbnMtc2VyaWYpOwp9Ci5lbnRyeS1zZWN1cml0eS1jYXJkIGhhLWljb24gewogIC0tbWRjLWljb24tc2l6ZTogMTZweDsKICBmbGV4OiBub25lOwp9Ci5lbnRyeS1hbGFybS1jYXJkIHsKICBtaW4taGVpZ2h0OiAyNDZweDsKICBiYWNrZ3JvdW5kLWltYWdlOiByYWRpYWwtZ3JhZGllbnQoZWxsaXBzZSBhdCA5NSUgMCUsIHZhcigtLWVudHJ5LXRpbnQpLCB0cmFuc3BhcmVudCA3MiUpOwp9Ci5lbnRyeS1hbGFybS1oZXJvIHsKICBkaXNwbGF5OiBmbGV4OwogIGdhcDogMTJweDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIG1hcmdpbjogMTNweCAwOwogIG1pbi13aWR0aDogMDsKfQouZW50cnktYWxhcm0tZW1ibGVtIHsKICB3aWR0aDogNDRweDsKICBoZWlnaHQ6IDQ0cHg7CiAgZGlzcGxheTogZ3JpZDsKICBwbGFjZS1pdGVtczogY2VudGVyOwogIGZsZXg6IG5vbmU7CiAgYm9yZGVyLXJhZGl1czogMTJweDsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKfQouZW50cnktYWxhcm0tZW1ibGVtIGhhLWljb24geyAtLW1kYy1pY29uLXNpemU6IDI0cHg7IH0KLmVudHJ5LWFsYXJtLXN0YXRlIHsKICBmb250OiA0MDAgY2xhbXAoMjJweCwgOGNxdywgMjhweCkvMS4xNyB2YXIoLS1oYXJib3JsaW5lLXVpLWZvbnQtZGlzcGxheSwgUGFsYXRpbm8sIEdlb3JnaWEsIHNlcmlmKTsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKfQouZW50cnktYWxhcm0tY2hhbmdlZCwKLmVudHJ5LWFsYXJtLW5vdGUgewogIG1hcmdpbi10b3A6IDNweDsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1hbGFybS1zdGF0IHsKICBkaXNwbGF5OiBmbGV4OwogIGFsaWduLWl0ZW1zOiBiYXNlbGluZTsKICBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47CiAgZ2FwOiA5cHg7CiAgcGFkZGluZzogOHB4IDA7CiAgYm9yZGVyLXRvcDogMXB4IHNvbGlkIHZhcigtLWVudHJ5LXN0cm9rZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1hbGFybS1zdGF0ID4gc3Ryb25nIHsgdGV4dC1hbGlnbjogZW5kOyB9Ci5lbnRyeS1hbGFybS1hY3Rpb25zIHsKICBkaXNwbGF5OiBncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDMsIG1pbm1heCgwLCAxZnIpKTsKICBnYXA6IDdweDsKICBtYXJnaW46IDEycHggMCAwOwp9Ci5lbnRyeS1hbGFybS1jdGEgewogIG1pbi13aWR0aDogMDsKICBtaW4taGVpZ2h0OiAzN3B4OwogIHBhZGRpbmc6IDRweCA1cHg7CiAgYm9yZGVyOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBib3JkZXItcmFkaXVzOiA5cHg7CiAgYmFja2dyb3VuZDogdmFyKC0tZW50cnktdGludCk7CiAgY29sb3I6IHZhcigtLWhhcmJvcmxpbmUtdWktaW5rLCB2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpKTsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKICBmb250OiA3MDAgMTJweC8xLjE1IHZhcigtLWhhcmJvcmxpbmUtdWktZm9udC11aSwgc3lzdGVtLXVpLCBzYW5zLXNlcmlmKTsKfQouZW50cnktYWxhcm0tY3RhLS1wcmltYXJ5Om5vdCg6ZGlzYWJsZWQpIHsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS1hY2NlbnQpOwogIGJvcmRlci1jb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBjb2xvcjogdmFyKC0taGFyYm9ybGluZS11aS1zdXJmYWNlLCB2YXIoLS1jYXJkLWJhY2tncm91bmQtY29sb3IpKTsKfQouZW50cnktYWxhcm0tbm90ZSB7CiAgZGlzcGxheTogZmxleDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGdhcDogNnB4OwogIG1hcmdpbi10b3A6IDEwcHg7CiAgbWluLWhlaWdodDogMTZweDsKICBmb250LXNpemU6IDExcHg7Cn0KLmVudHJ5LWFsYXJtLW5vdGUgaGEtaWNvbiB7IC0tbWRjLWljb24tc2l6ZTogMTNweDsgfQoKLmVudHJ5LXBvaW50cy1jYXJkIC5jYXJkLWhlYWRlciB7IG1hcmdpbi1ibG9jay1lbmQ6IDlweDsgfQouZW50cnktZmlsdGVycyB7CiAgZGlzcGxheTogZmxleDsKICBmbGV4LXdyYXA6IHdyYXA7CiAgYWxpZ24taXRlbXM6IGNlbnRlcjsKICBnYXA6IDVweDsKICBtYXJnaW46IDAgMCA5cHg7Cn0KLmVudHJ5LWZpbHRlciB7CiAgbWluLWhlaWdodDogMjhweDsKICBib3JkZXI6IDFweCBzb2xpZCB0cmFuc3BhcmVudDsKICBib3JkZXItcmFkaXVzOiA4cHg7CiAgcGFkZGluZzogMnB4IDhweDsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMXB4Owp9Ci5lbnRyeS1maWx0ZXJbZGF0YS1hY3Rpb249ImVudHJpZXM6YXR0ZW50aW9uIl0geyBjb2xvcjogdmFyKC0tZW50cnktYW1iZXIpOyB9Ci5lbnRyeS1maWx0ZXJbYXJpYS1wcmVzc2VkPSJ0cnVlIl0gewogIGJvcmRlci1jb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBjb2xvcjogdmFyKC0taGFyYm9ybGluZS11aS1pbmssIHZhcigtLXByaW1hcnktdGV4dC1jb2xvcikpOwogIGJhY2tncm91bmQ6IGNvbG9yLW1peChpbiBzcmdiLCB2YXIoLS1lbnRyeS1hY2NlbnQpIDI0JSwgdmFyKC0tZW50cnktdGludCkpOwp9Ci5lbnRyeS1zZW5zb3ItbGlzdCB7CiAgbGlzdC1zdHlsZTogbm9uZTsKICBtYXJnaW46IDA7CiAgcGFkZGluZzogMDsKfQouZW50cnktc2Vuc29yLXJvdywgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IHsKICBkaXNwbGF5OiBncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczogbWlubWF4KDAsIDFmcikgbWlubWF4KDEwNnB4LCAxNyUpIG1pbm1heCg3NnB4LCA5JSk7CiAgYWxpZ24taXRlbXM6IGNlbnRlcjsKICBnYXA6IDhweDsKICBwYWRkaW5nOiA0cHggMDsKICBtaW4taGVpZ2h0OiAzNHB4OwogIGJvcmRlci10b3A6IDFweCBzb2xpZCB2YXIoLS1lbnRyeS1zdHJva2UpOwogIGxpbmUtaGVpZ2h0OiAxLjI0OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktc2Vuc29yLWxhYmVsLC5lbnRyeS13aW5kb3ctc3VtbWFyeSA+IDpmaXJzdC1jaGlsZCB7CiAgZGlzcGxheTogZmxleDsKICBnYXA6IDlweDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIG1pbi13aWR0aDogMDsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKfQouZW50cnktc2Vuc29yLWxhYmVsIGhhLWljb24sLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IGhhLWljb24geyBjb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsgfQouZW50cnktc2Vuc29yLWxhYmVsID4gc3Ryb25nLC5lbnRyeS13aW5kb3ctc3VtbWFyeSBzdHJvbmcgeyBmb250LXdlaWdodDogNzAwOyB9Ci5lbnRyeS1zZW5zb3Itc3RhdGUgewogIG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOwogIG1pbi13aWR0aDogMDsKICBmb250LXNpemU6IDExcHg7Cn0KLmVudHJ5LXNlbnNvci1zdGF0ZSBzbWFsbCB7CiAgZGlzcGxheTogYmxvY2s7CiAgbWFyZ2luLXRvcDogM3B4OwogIGNvbG9yOiB2YXIoLS1lbnRyeS1ub3RlKTsKICBmb250LXNpemU6IDEwcHg7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gewogIGRpc3BsYXk6IGZsZXg7CiAgYWxpZ24taXRlbXM6IGZsZXgtZW5kOwogIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47CiAgZ2FwOiAzcHg7CiAgbWluLXdpZHRoOiAyY2g7CiAganVzdGlmeS1zZWxmOiBlbmQ7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIHsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKICBib3JkZXItY29sb3I6IHRyYW5zcGFyZW50OwogIGZvbnQtc2l6ZTogMTFweDsKICBmb250LXdlaWdodDogNjAwOwogIG1pbi1oZWlnaHQ6IDI3cHg7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIGhhLWljb24geyBkaXNwbGF5OiBub25lOyB9Ci5lbnRyeS10ZXh0LWJ1dHRvbiB7CiAgYm9yZGVyOiAwOwogIHBhZGRpbmc6IDNweCA0cHg7CiAgbWluLWhlaWdodDogMjlweDsKICBjb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDsKICBib3JkZXItcmFkaXVzOiA1cHg7CiAgZm9udC1zaXplOiAxMXB4OwogIHRleHQtYWxpZ246IGVuZDsKICBqdXN0aWZ5LXNlbGY6IGVuZDsKfQouZW50cnktdGV4dC1idXR0b246aG92ZXIgeyB0ZXh0LWRlY29yYXRpb246IHVuZGVybGluZTsgfQouZW50cnktZW1wdHkgewogIHBhZGRpbmc6IDExcHggMDsKICBib3JkZXItdG9wOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1tb2JpbGUtZm9vdCB7IGRpc3BsYXk6bm9uZTsgfQoKLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3Itcm93LAouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IHsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IG1pbm1heCgwLDFmcikgYXV0bzsKICBnYXA6IDVweCAxMXB4OwogIHBhZGRpbmctYmxvY2s6IDhweDsKICBmb250LXNpemU6IDEzcHg7Cn0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3ItbGFiZWwgeyBncmlkLWNvbHVtbjogMTsgZ3JpZC1yb3c6IDE7IH0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3Itc3RhdGUgewogIGdyaWQtY29sdW1uOiAxOwogIGdyaWQtcm93OiAyOwogIHBhZGRpbmctaW5saW5lLXN0YXJ0OiAyNXB4OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXNlbnNvci1hY3Rpb24gewogIGdyaWQtY29sdW1uOiAyOwogIGdyaWQtcm93OiAxIC8gc3BhbiAyOwp9Ci5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktc2Vuc29yLWFjdGlvbjplbXB0eSB7IGRpc3BsYXk6bm9uZTsgfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIHsKICBtaW4taGVpZ2h0OiA0MHB4OwogIHBhZGRpbmctaW5saW5lOiA5cHg7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktbW9iaWxlLWZvb3QgewogIGRpc3BsYXk6IGZsZXg7CiAganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOwogIGdhcDogOHB4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBib3JkZXItdG9wOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBwYWRkaW5nLXRvcDogNnB4OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5ID4gOmxhc3QtY2hpbGQgeyBncmlkLWNvbHVtbjogMjsgZ3JpZC1yb3c6IDEgLyBzcGFuIDI7IH0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS13aW5kb3ctc3VtbWFyeSA+IDpudGgtY2hpbGQoMikgeyBwYWRkaW5nLWlubGluZS1zdGFydDogMjVweDsgfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LWZpbHRlciwgLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS10ZXh0LWJ1dHRvbiB7IG1pbi1oZWlnaHQ6IDM2cHg7IH0KQGNvbnRhaW5lcihtYXgtd2lkdGg6IDMzNXB4KSB7CiAgLmVudHJ5LXNlY3VyaXR5LWNhcmQgeyBwYWRkaW5nLWlubGluZTogMTNweDsgfQp9CkBtZWRpYSAobWF4LXdpZHRoOiA3MDBweCkgewogIC5lbnRyeS1hbGFybS1jYXJkIHsgbWluLWhlaWdodDogMDsgcGFkZGluZzogMTNweDsgfQogIC5lbnRyeS1hbGFybS1tZXRyaWNzIHsgZGlzcGxheTogbm9uZTsgfQogIC5lbnRyeS1hbGFybS1jdGEgeyBtaW4taGVpZ2h0OiA0NHB4OyB9CiAgLmVudHJ5LWFsYXJtLWhlcm8geyBtYXJnaW46IDEwcHggMDsgfQogIC5lbnRyeS1hbGFybS1lbWJsZW0geyB3aWR0aDogNDFweDsgaGVpZ2h0OiA0MXB4OyB9CiAgLmVudHJ5LWFsYXJtLWFjdGlvbnMgeyBtYXJnaW4tdG9wOiA4cHg7IH0KfQpAbWVkaWEgKHBvaW50ZXI6IGNvYXJzZSkgewogIC5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktc2Vuc29yLWFjdGlvbiAuc2VjdXJpdHktbG9jay1idXR0b24sCiAgLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS10ZXh0LWJ1dHRvbiwKICAuZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LWZpbHRlciB7IG1pbi1oZWlnaHQ6IDQ0cHg7IH0KfQo=";
  static extraStylesheets=['styles/cards/security.css'];
  static rows=4;
  setConfig(config){
    if(!valid(config?.alarm,'alarm_control_panel'))throw Error('Set an alarm_control_panel entity in alarm.');
    super.setConfig(config);
  }
  // Protect all shortcuts exactly as on the Home card. No custom alarm service calls.
  get keypadAvailable(){return this.cfg?.read_only!==true&&this.alarmData.available&&this.alarmData.pin;}
  get modes(){return Number(this.entity(this.cfg?.alarm)?.attributes?.supported_features)||0;}
  activate(key){
    if(!['entry-keypad','entry-arm-stay','entry-arm-away'].includes(key)||!this.keypadAvailable)return;
    if(key!=='entry-keypad'&&(this.state(this.cfg.alarm)!=='disarmed'||!(this.modes&(key==='entry-arm-stay'?1:2))))return;
    super.activate('security-alarm');
  }
  checkedAt(){
    const when=new Date(this.entity(this.cfg.alarm)?.last_changed??'');
    if(!Number.isFinite(when.getTime()))return 'Last changed time unavailable';
    try{
      return 'Last changed '+new Intl.DateTimeFormat(this.locale,{timeZone:this.timezone,hour:'numeric',minute:'2-digit'}).format(when);
    }catch{return 'Last changed '+when.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});}
  }
  render(){
    if(!this.cfg)return '';
    const a=this.alarmData;
    const title=this.cfg.title||'Alarm panel';
    const points=[...readGroup(this,'doors'),...readGroup(this,'windows')];
    const tally=detailCounts(points);
    const actual=this.state(this.cfg.alarm);
    const row=(name,value,tone)=>'<div class="entry-alarm-stat"><span>'+h(name)+'</span><strong class="entry-tone--'+tone+'">'+h(value)+'</strong></div>';
    const button=(key,name,disabled,primary=false)=>press(key,name,'entry-alarm-cta'+(primary?' entry-alarm-cta--primary':''),
      (disabled?' disabled':'')+' aria-haspopup="dialog"');
    const legal=this.keypadAvailable;
    const isDisarmed=actual==='disarmed';
    const note=!a.available?'Alarm state unavailable. Controls are disabled.':this.cfg.read_only===true?'Alarm controls are read-only.':
      !a.pin?'Read-only until the panel requires a code.':'Choose the mode and enter your code in the native keypad.';
    const tone=a.tone==='clear'?'good':a.tone==='problem'?'alert':'caution';
    const statusText=a.available?a.label:'Status unavailable';
    return section(this,title,'entry-alarm-card',
      '<div class="entry-alarm-hero"><span class="entry-alarm-emblem entry-tone--'+tone+'">'+icon(a.icon)+'</span><div>'+
      '<p class="entry-alarm-state">'+h(statusText)+'</p><p class="entry-alarm-changed">'+h(this.checkedAt())+'</p></div></div>'+
      '<div class="entry-alarm-metrics">'+row('Open entry points',tally.label,tally.tone)+
      row('Panel connection',a.available?'Reporting':'Unavailable',a.available?'good':'caution')+'</div>'+
      '<div class="entry-alarm-actions" aria-label="Alarm shortcuts">'+
      button('entry-arm-stay','Arm stay…',!legal||!isDisarmed||!(this.modes&1),true)+
      button('entry-arm-away','Arm away…',!legal||!isDisarmed||!(this.modes&2))+
      button('entry-keypad','Keypad',!legal)+'</div>'+
      '<p class="entry-alarm-note">'+icon('lock-outline')+h(note)+'</p>');
  }
}

class NavySecurityEntryPoints extends SecurityBase {
  static stylesheet="data:text/css;base64,LyogU2VjdXJpdHkgb3ZlcnZpZXcgY2FyZHM6IHNjb3BlZCB0byB0aGVpciBvd24gU2hhZG93IERPTSwgcmV1c2UgdGhlIE5hdnkgSG9tZSB0aGVtZS4gKi8KOmhvc3QgewogIC0tZW50cnktZ3JlZW46ICMxNDY3NTQ7CiAgLS1lbnRyeS1hbWJlcjogIzgwNTYwMDsKICAtLWVudHJ5LXJlZDogI2E2MmU0MzsKICAtLWVudHJ5LW5vdGU6IHZhcigtLWhhcmJvcmxpbmUtdWktbXV0ZWQsIHZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKSk7CiAgLS1lbnRyeS1hY2NlbnQ6IHZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50LCB2YXIoLS1wcmltYXJ5LWNvbG9yKSk7CiAgLS1lbnRyeS1zdHJva2U6IHZhcigtLWhhcmJvcmxpbmUtdWktbGluZSwgdmFyKC0tZGl2aWRlci1jb2xvcikpOwogIC0tZW50cnktdGludDogdmFyKC0taGFyYm9ybGluZS11aS10aW50LCB2YXIoLS1zZWNvbmRhcnktYmFja2dyb3VuZC1jb2xvcikpOwp9Cjpob3N0KFtoYXJib3JsaW5lLXVpLWRhcmtdKSB7CiAgLS1lbnRyeS1ncmVlbjogIzhjZGJjMjsKICAtLWVudHJ5LWFtYmVyOiAjZmZkNDhhOwogIC0tZW50cnktcmVkOiAjZmY5ZWFjOwp9Ci5lbnRyeS10b25lLS1nb29kIHsgY29sb3I6IHZhcigtLWVudHJ5LWdyZWVuKTsgfQouZW50cnktdG9uZS0tY2F1dGlvbiB7IGNvbG9yOiB2YXIoLS1lbnRyeS1hbWJlcik7IH0KLmVudHJ5LXRvbmUtLWFsZXJ0IHsgY29sb3I6IHZhcigtLWVudHJ5LXJlZCk7IH0KLmVudHJ5LXRvbmUtLXF1aWV0IHsgY29sb3I6IHZhcigtLWVudHJ5LW5vdGUpOyB9Ci5lbnRyeS1zZWN1cml0eS1jYXJkIHsKICB3aWR0aDogMTAwJTsKICBwYWRkaW5nOiAxNnB4IDE4cHg7CiAgY29sb3I6IHZhcigtLWhhcmJvcmxpbmUtdWktaW5rLCB2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpKTsKICBmb250LWZhbWlseTogdmFyKC0taGFyYm9ybGluZS11aS1mb250LXVpLCBMYXRvLCBzeXN0ZW0tdWksIHNhbnMtc2VyaWYpOwp9Ci5lbnRyeS1zZWN1cml0eS1jYXJkIGhhLWljb24gewogIC0tbWRjLWljb24tc2l6ZTogMTZweDsKICBmbGV4OiBub25lOwp9Ci5lbnRyeS1hbGFybS1jYXJkIHsKICBtaW4taGVpZ2h0OiAyNDZweDsKICBiYWNrZ3JvdW5kLWltYWdlOiByYWRpYWwtZ3JhZGllbnQoZWxsaXBzZSBhdCA5NSUgMCUsIHZhcigtLWVudHJ5LXRpbnQpLCB0cmFuc3BhcmVudCA3MiUpOwp9Ci5lbnRyeS1hbGFybS1oZXJvIHsKICBkaXNwbGF5OiBmbGV4OwogIGdhcDogMTJweDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIG1hcmdpbjogMTNweCAwOwogIG1pbi13aWR0aDogMDsKfQouZW50cnktYWxhcm0tZW1ibGVtIHsKICB3aWR0aDogNDRweDsKICBoZWlnaHQ6IDQ0cHg7CiAgZGlzcGxheTogZ3JpZDsKICBwbGFjZS1pdGVtczogY2VudGVyOwogIGZsZXg6IG5vbmU7CiAgYm9yZGVyLXJhZGl1czogMTJweDsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKfQouZW50cnktYWxhcm0tZW1ibGVtIGhhLWljb24geyAtLW1kYy1pY29uLXNpemU6IDI0cHg7IH0KLmVudHJ5LWFsYXJtLXN0YXRlIHsKICBmb250OiA0MDAgY2xhbXAoMjJweCwgOGNxdywgMjhweCkvMS4xNyB2YXIoLS1oYXJib3JsaW5lLXVpLWZvbnQtZGlzcGxheSwgUGFsYXRpbm8sIEdlb3JnaWEsIHNlcmlmKTsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKfQouZW50cnktYWxhcm0tY2hhbmdlZCwKLmVudHJ5LWFsYXJtLW5vdGUgewogIG1hcmdpbi10b3A6IDNweDsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1hbGFybS1zdGF0IHsKICBkaXNwbGF5OiBmbGV4OwogIGFsaWduLWl0ZW1zOiBiYXNlbGluZTsKICBqdXN0aWZ5LWNvbnRlbnQ6IHNwYWNlLWJldHdlZW47CiAgZ2FwOiA5cHg7CiAgcGFkZGluZzogOHB4IDA7CiAgYm9yZGVyLXRvcDogMXB4IHNvbGlkIHZhcigtLWVudHJ5LXN0cm9rZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1hbGFybS1zdGF0ID4gc3Ryb25nIHsgdGV4dC1hbGlnbjogZW5kOyB9Ci5lbnRyeS1hbGFybS1hY3Rpb25zIHsKICBkaXNwbGF5OiBncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczogcmVwZWF0KDMsIG1pbm1heCgwLCAxZnIpKTsKICBnYXA6IDdweDsKICBtYXJnaW46IDEycHggMCAwOwp9Ci5lbnRyeS1hbGFybS1jdGEgewogIG1pbi13aWR0aDogMDsKICBtaW4taGVpZ2h0OiAzN3B4OwogIHBhZGRpbmc6IDRweCA1cHg7CiAgYm9yZGVyOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBib3JkZXItcmFkaXVzOiA5cHg7CiAgYmFja2dyb3VuZDogdmFyKC0tZW50cnktdGludCk7CiAgY29sb3I6IHZhcigtLWhhcmJvcmxpbmUtdWktaW5rLCB2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpKTsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKICBmb250OiA3MDAgMTJweC8xLjE1IHZhcigtLWhhcmJvcmxpbmUtdWktZm9udC11aSwgc3lzdGVtLXVpLCBzYW5zLXNlcmlmKTsKfQouZW50cnktYWxhcm0tY3RhLS1wcmltYXJ5Om5vdCg6ZGlzYWJsZWQpIHsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS1hY2NlbnQpOwogIGJvcmRlci1jb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBjb2xvcjogdmFyKC0taGFyYm9ybGluZS11aS1zdXJmYWNlLCB2YXIoLS1jYXJkLWJhY2tncm91bmQtY29sb3IpKTsKfQouZW50cnktYWxhcm0tbm90ZSB7CiAgZGlzcGxheTogZmxleDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGdhcDogNnB4OwogIG1hcmdpbi10b3A6IDEwcHg7CiAgbWluLWhlaWdodDogMTZweDsKICBmb250LXNpemU6IDExcHg7Cn0KLmVudHJ5LWFsYXJtLW5vdGUgaGEtaWNvbiB7IC0tbWRjLWljb24tc2l6ZTogMTNweDsgfQoKLmVudHJ5LXBvaW50cy1jYXJkIC5jYXJkLWhlYWRlciB7IG1hcmdpbi1ibG9jay1lbmQ6IDlweDsgfQouZW50cnktZmlsdGVycyB7CiAgZGlzcGxheTogZmxleDsKICBmbGV4LXdyYXA6IHdyYXA7CiAgYWxpZ24taXRlbXM6IGNlbnRlcjsKICBnYXA6IDVweDsKICBtYXJnaW46IDAgMCA5cHg7Cn0KLmVudHJ5LWZpbHRlciB7CiAgbWluLWhlaWdodDogMjhweDsKICBib3JkZXI6IDFweCBzb2xpZCB0cmFuc3BhcmVudDsKICBib3JkZXItcmFkaXVzOiA4cHg7CiAgcGFkZGluZzogMnB4IDhweDsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMXB4Owp9Ci5lbnRyeS1maWx0ZXJbZGF0YS1hY3Rpb249ImVudHJpZXM6YXR0ZW50aW9uIl0geyBjb2xvcjogdmFyKC0tZW50cnktYW1iZXIpOyB9Ci5lbnRyeS1maWx0ZXJbYXJpYS1wcmVzc2VkPSJ0cnVlIl0gewogIGJvcmRlci1jb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBjb2xvcjogdmFyKC0taGFyYm9ybGluZS11aS1pbmssIHZhcigtLXByaW1hcnktdGV4dC1jb2xvcikpOwogIGJhY2tncm91bmQ6IGNvbG9yLW1peChpbiBzcmdiLCB2YXIoLS1lbnRyeS1hY2NlbnQpIDI0JSwgdmFyKC0tZW50cnktdGludCkpOwp9Ci5lbnRyeS1zZW5zb3ItbGlzdCB7CiAgbGlzdC1zdHlsZTogbm9uZTsKICBtYXJnaW46IDA7CiAgcGFkZGluZzogMDsKfQouZW50cnktc2Vuc29yLXJvdywgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IHsKICBkaXNwbGF5OiBncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczogbWlubWF4KDAsIDFmcikgbWlubWF4KDEwNnB4LCAxNyUpIG1pbm1heCg3NnB4LCA5JSk7CiAgYWxpZ24taXRlbXM6IGNlbnRlcjsKICBnYXA6IDhweDsKICBwYWRkaW5nOiA0cHggMDsKICBtaW4taGVpZ2h0OiAzNHB4OwogIGJvcmRlci10b3A6IDFweCBzb2xpZCB2YXIoLS1lbnRyeS1zdHJva2UpOwogIGxpbmUtaGVpZ2h0OiAxLjI0OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktc2Vuc29yLWxhYmVsLC5lbnRyeS13aW5kb3ctc3VtbWFyeSA+IDpmaXJzdC1jaGlsZCB7CiAgZGlzcGxheTogZmxleDsKICBnYXA6IDlweDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIG1pbi13aWR0aDogMDsKICBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsKfQouZW50cnktc2Vuc29yLWxhYmVsIGhhLWljb24sLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IGhhLWljb24geyBjb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsgfQouZW50cnktc2Vuc29yLWxhYmVsID4gc3Ryb25nLC5lbnRyeS13aW5kb3ctc3VtbWFyeSBzdHJvbmcgeyBmb250LXdlaWdodDogNzAwOyB9Ci5lbnRyeS1zZW5zb3Itc3RhdGUgewogIG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOwogIG1pbi13aWR0aDogMDsKICBmb250LXNpemU6IDExcHg7Cn0KLmVudHJ5LXNlbnNvci1zdGF0ZSBzbWFsbCB7CiAgZGlzcGxheTogYmxvY2s7CiAgbWFyZ2luLXRvcDogM3B4OwogIGNvbG9yOiB2YXIoLS1lbnRyeS1ub3RlKTsKICBmb250LXNpemU6IDEwcHg7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gewogIGRpc3BsYXk6IGZsZXg7CiAgYWxpZ24taXRlbXM6IGZsZXgtZW5kOwogIGZsZXgtZGlyZWN0aW9uOiBjb2x1bW47CiAgZ2FwOiAzcHg7CiAgbWluLXdpZHRoOiAyY2g7CiAganVzdGlmeS1zZWxmOiBlbmQ7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIHsKICBiYWNrZ3JvdW5kOiB2YXIoLS1lbnRyeS10aW50KTsKICBib3JkZXItY29sb3I6IHRyYW5zcGFyZW50OwogIGZvbnQtc2l6ZTogMTFweDsKICBmb250LXdlaWdodDogNjAwOwogIG1pbi1oZWlnaHQ6IDI3cHg7Cn0KLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIGhhLWljb24geyBkaXNwbGF5OiBub25lOyB9Ci5lbnRyeS10ZXh0LWJ1dHRvbiB7CiAgYm9yZGVyOiAwOwogIHBhZGRpbmc6IDNweCA0cHg7CiAgbWluLWhlaWdodDogMjlweDsKICBjb2xvcjogdmFyKC0tZW50cnktYWNjZW50KTsKICBiYWNrZ3JvdW5kOiB0cmFuc3BhcmVudDsKICBib3JkZXItcmFkaXVzOiA1cHg7CiAgZm9udC1zaXplOiAxMXB4OwogIHRleHQtYWxpZ246IGVuZDsKICBqdXN0aWZ5LXNlbGY6IGVuZDsKfQouZW50cnktdGV4dC1idXR0b246aG92ZXIgeyB0ZXh0LWRlY29yYXRpb246IHVuZGVybGluZTsgfQouZW50cnktZW1wdHkgewogIHBhZGRpbmc6IDExcHggMDsKICBib3JkZXItdG9wOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBjb2xvcjogdmFyKC0tZW50cnktbm90ZSk7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1tb2JpbGUtZm9vdCB7IGRpc3BsYXk6bm9uZTsgfQoKLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3Itcm93LAouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5IHsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IG1pbm1heCgwLDFmcikgYXV0bzsKICBnYXA6IDVweCAxMXB4OwogIHBhZGRpbmctYmxvY2s6IDhweDsKICBmb250LXNpemU6IDEzcHg7Cn0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3ItbGFiZWwgeyBncmlkLWNvbHVtbjogMTsgZ3JpZC1yb3c6IDE7IH0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS1zZW5zb3Itc3RhdGUgewogIGdyaWQtY29sdW1uOiAxOwogIGdyaWQtcm93OiAyOwogIHBhZGRpbmctaW5saW5lLXN0YXJ0OiAyNXB4OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXNlbnNvci1hY3Rpb24gewogIGdyaWQtY29sdW1uOiAyOwogIGdyaWQtcm93OiAxIC8gc3BhbiAyOwp9Ci5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktc2Vuc29yLWFjdGlvbjplbXB0eSB7IGRpc3BsYXk6bm9uZTsgfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXNlbnNvci1hY3Rpb24gLnNlY3VyaXR5LWxvY2stYnV0dG9uIHsKICBtaW4taGVpZ2h0OiA0MHB4OwogIHBhZGRpbmctaW5saW5lOiA5cHg7CiAgZm9udC1zaXplOiAxMnB4Owp9Ci5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktbW9iaWxlLWZvb3QgewogIGRpc3BsYXk6IGZsZXg7CiAganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOwogIGdhcDogOHB4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBib3JkZXItdG9wOiAxcHggc29saWQgdmFyKC0tZW50cnktc3Ryb2tlKTsKICBwYWRkaW5nLXRvcDogNnB4OwogIGZvbnQtc2l6ZTogMTJweDsKfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LXdpbmRvdy1zdW1tYXJ5ID4gOmxhc3QtY2hpbGQgeyBncmlkLWNvbHVtbjogMjsgZ3JpZC1yb3c6IDEgLyBzcGFuIDI7IH0KLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS13aW5kb3ctc3VtbWFyeSA+IDpudGgtY2hpbGQoMikgeyBwYWRkaW5nLWlubGluZS1zdGFydDogMjVweDsgfQouZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LWZpbHRlciwgLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS10ZXh0LWJ1dHRvbiB7IG1pbi1oZWlnaHQ6IDM2cHg7IH0KQGNvbnRhaW5lcihtYXgtd2lkdGg6IDMzNXB4KSB7CiAgLmVudHJ5LXNlY3VyaXR5LWNhcmQgeyBwYWRkaW5nLWlubGluZTogMTNweDsgfQp9CkBtZWRpYSAobWF4LXdpZHRoOiA3MDBweCkgewogIC5lbnRyeS1hbGFybS1jYXJkIHsgbWluLWhlaWdodDogMDsgcGFkZGluZzogMTNweDsgfQogIC5lbnRyeS1hbGFybS1tZXRyaWNzIHsgZGlzcGxheTogbm9uZTsgfQogIC5lbnRyeS1hbGFybS1jdGEgeyBtaW4taGVpZ2h0OiA0NHB4OyB9CiAgLmVudHJ5LWFsYXJtLWhlcm8geyBtYXJnaW46IDEwcHggMDsgfQogIC5lbnRyeS1hbGFybS1lbWJsZW0geyB3aWR0aDogNDFweDsgaGVpZ2h0OiA0MXB4OyB9CiAgLmVudHJ5LWFsYXJtLWFjdGlvbnMgeyBtYXJnaW4tdG9wOiA4cHg7IH0KfQpAbWVkaWEgKHBvaW50ZXI6IGNvYXJzZSkgewogIC5lbnRyeS1wb2ludHMtY2FyZC0tY29tcGFjdCAuZW50cnktc2Vuc29yLWFjdGlvbiAuc2VjdXJpdHktbG9jay1idXR0b24sCiAgLmVudHJ5LXBvaW50cy1jYXJkLS1jb21wYWN0IC5lbnRyeS10ZXh0LWJ1dHRvbiwKICAuZW50cnktcG9pbnRzLWNhcmQtLWNvbXBhY3QgLmVudHJ5LWZpbHRlciB7IG1pbi1oZWlnaHQ6IDQ0cHg7IH0KfQo=";
  static extraStylesheets=['styles/cards/security.css'];
  static rows=4;
  constructor(){
    super();
    this.mobileQuery=typeof matchMedia==='function'?matchMedia('(max-width: 700px)'):null;
    this.resizeEntry=()=>this.update();
  }
  connectedCallback(){
    super.connectedCallback();
    this.mobileQuery?.addEventListener?.('change',this.resizeEntry);
  }
  disconnectedCallback(){
    this.mobileQuery?.removeEventListener?.('change',this.resizeEntry);
  }
  setConfig(config){
    this.entryFilter=undefined;
    super.setConfig(config);
  }
  get entryCompact(){return this.compact||this.mobileQuery?.matches===true;}
  get filter(){
    return this.entryFilter||(filters.includes(this.cfg?.default_filter)?this.cfg.default_filter:this.entryCompact?'attention':'all');
  }
  get entries(){
    const locks=readGroup(this,'locks');
    const windows=readGroup(this,'windows');
    const paired=new Set();
    // Never infer associations by similar names. Only a configured lock paired by exact ID.
    const doors=readGroup(this,'doors').map(door=>{
      const other=locks.find(lock=>lock.id===door.pairedLock);
      if(!other||!valid(door.id,'binary_sensor')){
        return {...door,control:valid(door.id,'cover')&&this.canControl('close',door.id)?'close':null};
      }
      paired.add(other.id);
      const worst=other.rank<door.rank?other:door;
      return {...door,rank:worst.rank,tone:worst.tone,
        status:door.status+' · '+(other.reading.unknown?'lock status unavailable':other.status.toLowerCase()),
        note:[door.note,other.note].filter(Boolean).join(' · '),
        control:this.canControl('lock',other.id)?'lock':null,
        controlId:other.id};
    });
    const lockRows=locks.map(row=>({...row,control:this.canControl('lock',row.id)?'lock':null}));
    const compare=(a,b)=>a.rank-b.rank;
    const all=[...doors,...lockRows.filter(row=>!paired.has(row.id)),...windows].sort(compare);
    return {all,attention:all.filter(row=>row.rank<4),locks:lockRows.sort(compare),doors:doors.sort(compare),windows:windows.sort(compare)};
  }
  canControl(kind,id){
    if(this.cfg?.read_only===true||!['lock','close'].includes(kind)||!super.canControl(kind,id))return false;
    if(kind==='lock'){
      // An explicitly paired open, unknown, or faulty contact is not a safe place to drive a bolt.
      const pair=configured(this.cfg,'doors').filter(item=>item?.lock===id&&valid(item.entity,'binary_sensor'));
      if(pair.some(item=>!contactState(this,item.entity).closed||health(this,item)))return false;
    }
    return !health(this,this.controlConfig(kind,id));
  }
  get attentionTitle(){return this.cfg?.title||'Exterior entry points';}
  filterButton(key,label,selected,css='entry-filter'){
    return css==='entry-filter'?choiceButton({value:'entries:'+key,label,selected: key===selected,className:css}):press('entries:'+key,label,css);
  }
  activate(key){
    if(key.startsWith('entries:')){
      const value=key.slice('entries:'.length);
      if(!filters.includes(value))return;
      const old=this.filter;
      this.entryFilter=value; this.update();
      if(value!==old){
        if(this.entryCompact&&value==='attention')this.focusAction('entries:all');
        else this.focusAction('entries:'+value);
      }
      return;
    }
    super.activate(key);
  }
  renderRow(row){
    const controlMarkup=row.control?this.controlMarkup({control:row.control,id:row.controlId||row.id,name:row.name})
      .replace('>Close</button>','>Close…</button>'):'';
    return '<li class="entry-sensor-row"><div class="entry-sensor-label">'+icon(row.icon)+'<strong>'+h(row.name)+'</strong></div>'+
      '<div class="entry-sensor-state entry-tone--'+row.tone+'"><span>'+h(row.status)+'</span>'+
      (row.note?'<small>'+h(row.note)+'</small>':'')+'</div><div class="entry-sensor-action">'+controlMarkup+'</div></li>';
  }
  windowSummary(rows,selected,mobile=false){
    const state=detailCounts(rows);
    return '<div class="'+(mobile?'entry-mobile-foot':'entry-window-summary')+'"><span>'+
      (mobile?'':icon(groupIcons.windows))+'<strong>Windows</strong>'+
      (mobile?' · <span class="entry-window-mobile-label entry-tone--'+state.tone+'">'+h(state.label)+'</span>':'')+'</span>'+
      (mobile?this.filterButton('all','All entry points ›',selected,'entry-text-button'):
        '<span class="entry-tone--'+state.tone+'">'+h(state.label)+'</span>'+
        (rows.length?this.filterButton('windows','View sensors ›',selected,'entry-text-button'):'<span></span>'))+'</div>';
  }
  render(){
    if(!this.cfg)return '';
    const data=this.entries, compact=this.entryCompact;
    const filter=this.filter;
    const count=data.attention.length;
    const title=compact&&filter==='attention'?'Needs attention'+(count?' · '+count:''):this.attentionTitle;
    const showFilters=!(compact&&filter==='attention');
    const nav=showFilters?'<div class="entry-filters" role="group" aria-label="Filter entry points">'+
      filters.map(k=>this.filterButton(k,filterNames[k]+(k==='attention'?' · '+count:''),filter)).join('')+'</div>':'';
    let rows=data[filter]??data.all;
    // Healthy windows are summarized, not silently removed: their complete list is one tap away.
    if(filter==='all')rows=rows.filter(row=>row.group!=='windows'||row.rank<4);
    const empty=filter==='attention'?(data.all.length?'No monitored entries need attention.':'No entry points are configured.'):
      filter==='all'&&data.all.length?'See the window sensors below.':'No '+(filter==='all'?'entry points':filter)+' configured.';
    const list=rows.length?'<ul class="entry-sensor-list" aria-label="'+h(filterNames[filter])+'">'+rows.map(row=>this.renderRow(row)).join('')+'</ul>':
      '<p class="entry-empty">'+h(empty)+'</p>';
    const summary=compact&&filter==='attention'?this.windowSummary(data.windows,filter,true):filter==='all'?this.windowSummary(data.windows,filter):'';
    return section(this,title,'entry-points-card'+(compact?' entry-points-card--compact':''),nav+list+summary);
  }
}

for(const [tag,component,name,description] of [
  ['harborline-ui-security-alarm-panel',NavySecurityAlarmPanel,'Navy Security · Alarm panel','Alarm state and native code-required keypad.'],
  ['harborline-ui-security-entry-points',NavySecurityEntryPoints,'Navy Security · Exterior entry points','Door, garage, lock and window monitoring with exception-first filters.'],
]){
  if(!customElements.get(tag))customElements.define(tag,component);
  window.customCards??=[];
  if(!window.customCards.some(entry=>entry.type===tag))window.customCards.push({type:tag,name,description,preview:false});
}
