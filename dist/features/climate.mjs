/* Desktop Climate uses HA entity capabilities and native climate service calls. */
await customElements.whenDefined('harborline-ui-home-team-tracker');
const Base=Object.getPrototypeOf(customElements.get('harborline-ui-home-team-tracker'));
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modeNames={off:'Off',heat:'Heat',cool:'Cool',heat_cool:'Heat/cool',auto:'Auto',dry:'Dry',fan_only:'Fan'};
const sleepMs=20000;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const getName=s=>modeNames[s]||s;
class NavyDesktopClimate extends Base {
  static stylesheet='data:text/css;base64,LmRlc2stY2xpbWF0ZXtwYWRkaW5nOjE2cHggMThweDtjb250YWluZXItdHlwZTppbmxpbmUtc2l6ZX0KLmRlc2stY2xpbWF0ZS1ncmlke2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6cmVwZWF0KDMsbWlubWF4KDAsMWZyKSk7Z2FwOjEwcHg7bWFyZ2luLXRvcDoxMnB4fQouZGVzay1jbGltYXRlLXpvbmV7ZGlzcGxheTpncmlkO2dyaWQtdGVtcGxhdGUtcm93czphdXRvIDFmciBhdXRvIDE0cHg7bWluLXdpZHRoOjA7bWluLWhlaWdodDoxNjBweDtnYXA6OHB4O2JvcmRlci1yYWRpdXM6dmFyKC0taGFyYm9ybGluZS11aS1yYWRpdXMtY29udHJvbCwxNHB4KTtiYWNrZ3JvdW5kOnZhcigtLWhhcmJvcmxpbmUtdWktdGludCx2YXIoLS1zZWNvbmRhcnktYmFja2dyb3VuZC1jb2xvcikpO3BhZGRpbmc6MTJweH0KLmRlc2stY2xpbWF0ZS16b25lLXRvcCwuZGVzay1jbGltYXRlLW5hbWUsLmRlc2stY2xpbWF0ZS1yZWFkaW5ne2Rpc3BsYXk6ZmxleDthbGlnbi1pdGVtczpjZW50ZXI7Z2FwOjZweH0KLmRlc2stY2xpbWF0ZS16b25lLXRvcHthbGlnbi1pdGVtczpmbGV4LXN0YXJ0O2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2ZsZXgtd3JhcDp3cmFwfQouZGVzay1jbGltYXRlLW5hbWV7YmFja2dyb3VuZDpub25lO2JvcmRlcjowO3BhZGRpbmc6MDtjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpO2ZvbnQ6aW5oZXJpdDtmb250LXNpemU6MTRweDtmb250LXdlaWdodDo3NTA7d2hpdGUtc3BhY2U6bm93cmFwfQpidXR0b24uZGVzay1jbGltYXRlLW5hbWV7Y3Vyc29yOnBvaW50ZXJ9Ci5kZXNrLWNsaW1hdGUtbmFtZSBoYS1pY29uey0tbWRjLWljb24tc2l6ZToxN3B4O2NvbG9yOnZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50KX0KLmRlc2stY2xpbWF0ZS1zdGF0dXN7Zm9udC1zaXplOjExcHg7Y29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpO2xpbmUtaGVpZ2h0OjE2cHh9Ci5kZXNrLWNsaW1hdGUtc3RhdHVzLmlzLWhlYXRpbmd7Y29sb3I6dmFyKC0td2FybmluZy1jb2xvcix2YXIoLS1oYXJib3JsaW5lLXVpLWFjY2VudCkpfQouZGVzay1jbGltYXRlLXN0YXR1cy5pcy1jb29saW5ne2NvbG9yOnZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50KX0KLmRlc2stY2xpbWF0ZS1yZWFkaW5ne2FsaWduLWl0ZW1zOmJhc2VsaW5lO2ZsZXgtd3JhcDp3cmFwfQouZGVzay1jbGltYXRlLXJlYWRpbmcgc3Ryb25ne2xpbmUtaGVpZ2h0OjE7Zm9udDo0MDAgY2xhbXAoMjZweCw1Y3F3LDQwcHgpLzEgdmFyKC0taGFyYm9ybGluZS1mb250LWRpc3BsYXksR2VvcmdpYSxzZXJpZik7Zm9udC12YXJpYW50LW51bWVyaWM6dGFidWxhci1udW1zfQouZGVzay1jbGltYXRlLXJlYWRpbmcgc3Ryb25nIHNtYWxse2ZvbnQtc2l6ZTouNDhlbTtmb250LXdlaWdodDo1MDA7bWFyZ2luLWlubGluZS1zdGFydDoycHh9Ci5kZXNrLWNsaW1hdGUtcmVhZGluZyBzcGFue2ZvbnQtc2l6ZToxMXB4O2NvbG9yOnZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKX0KLmRlc2stY2xpbWF0ZS1jb250cm9sc3tkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOm1pbm1heCgwLDEuMWZyKSBtaW5tYXgoMCwxZnIpO2dhcDo3cHh9Ci5kZXNrLWNsaW1hdGUtY29udHJvbHMgPiBkaXZ7ZGlzcGxheTpncmlkO2dhcDo0cHg7bWluLXdpZHRoOjB9Ci5kZXNrLWNsaW1hdGUtbGFiZWx7Zm9udC1zaXplOjEwcHg7Y29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpO3RleHQtdHJhbnNmb3JtOnVwcGVyY2FzZTtsZXR0ZXItc3BhY2luZzouMDRlbX0KLmRlc2stY2xpbWF0ZS1zdGVwcGVyLC5kZXNrLWNsaW1hdGUtY29udHJvbHMgc2VsZWN0LC5kZXNrLWNsaW1hdGUtcmFuZ2UsLmRlc2stY2xpbWF0ZS1ibGFua3tib3gtc2l6aW5nOmJvcmRlci1ib3g7bWluLWhlaWdodDozNHB4O2lubGluZS1zaXplOjEwMCU7Ym9yZGVyLXJhZGl1czo4cHg7YmFja2dyb3VuZDp2YXIoLS1oYXJib3JsaW5lLXVpLXN1cmZhY2UsdmFyKC0taGEtY2FyZC1iYWNrZ3JvdW5kLHZhcigtLWNhcmQtYmFja2dyb3VuZC1jb2xvcikpKTtjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpO2JvcmRlcjoxcHggc29saWQgdmFyKC0taGFyYm9ybGluZS11aS1saW5lLHZhcigtLWRpdmlkZXItY29sb3IpKTtmb250OmluaGVyaXQ7Zm9udC1zaXplOjEycHh9Ci5kZXNrLWNsaW1hdGUtY29udHJvbHMgc2VsZWN0e3BhZGRpbmctaW5saW5lOjZweDttaW4td2lkdGg6MDtjb2xvci1zY2hlbWU6bGlnaHQgZGFya30KLmRlc2stY2xpbWF0ZS1zdGVwcGVye2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyIGF1dG8gMWZyO2FsaWduLWl0ZW1zOmNlbnRlcjt0ZXh0LWFsaWduOmNlbnRlcjtnYXA6MnB4O3BhZGRpbmctaW5saW5lOjJweH0KLmRlc2stY2xpbWF0ZS1zdGVwe2JvcmRlcjowO2JhY2tncm91bmQ6bm9uZTtjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpO21pbi1oZWlnaHQ6MzBweDtmb250OmluaGVyaXQ7Zm9udC1zaXplOjE3cHg7Y3Vyc29yOnBvaW50ZXI7cGFkZGluZzowIDJweH0KLmRlc2stY2xpbWF0ZS1zdGVwOmRpc2FibGVkLC5kZXNrLWNsaW1hdGUtY29udHJvbHMgc2VsZWN0OmRpc2FibGVke29wYWNpdHk6LjU7Y3Vyc29yOmRlZmF1bHR9Ci5kZXNrLWNsaW1hdGUtc3RlcHBlciBzdHJvbmd7Zm9udC12YXJpYW50LW51bWVyaWM6dGFidWxhci1udW1zfQouZGVzay1jbGltYXRlLXJhbmdle2N1cnNvcjpwb2ludGVyfQouZGVzay1jbGltYXRlLWJsYW5re2Rpc3BsYXk6Z3JpZDtwbGFjZS1pdGVtczpjZW50ZXI7Y29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpfQouZGVzay1jbGltYXRlLXpvbmUuaXMtb2ZmbGluZSAuZGVzay1jbGltYXRlLXJlYWRpbmcsLmRlc2stY2xpbWF0ZS16b25lLmlzLW9mZmxpbmUgLmRlc2stY2xpbWF0ZS1jb250cm9sc3tvcGFjaXR5Oi43NH0KLmRlc2stY2xpbWF0ZS1mZWVkYmFja3tmb250LXNpemU6MTFweDtjb2xvcjp2YXIoLS1zZWNvbmRhcnktdGV4dC1jb2xvcik7bWluLWhlaWdodDoxNHB4fQouZGVzay1jbGltYXRlIDppcyhidXR0b24sIHNlbGVjdCk6Zm9jdXMtdmlzaWJsZXtvdXRsaW5lOjJweCBzb2xpZCB2YXIoLS1oYXJib3JsaW5lLXVpLWFjY2VudCk7b3V0bGluZS1vZmZzZXQ6MnB4fQpAY29udGFpbmVyKG1heC13aWR0aDo1NDBweCl7LmRlc2stY2xpbWF0ZS1jb250cm9sc3tncmlkLXRlbXBsYXRlLWNvbHVtbnM6bWlubWF4KDAsMWZyKX19CkBjb250YWluZXIobWF4LXdpZHRoOjM2NXB4KXsuZGVzay1jbGltYXRlLWdyaWR7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmcn19Cg==';
  static rows=3;
  setConfig(cfg){
    const zones=(cfg.zones??[]).filter(z=>typeof z?.entity==='string'&&/^climate\.[a-z0-9_]+$/.test(z.entity));
    if(!zones.length)throw Error('Set at least one climate zone.');
    super.setConfig({...cfg,zones});
  }
  constructor(){
    super();
    this.pending=new Map();
    this.feedback=new Map();
    this.content.addEventListener('change',e=>{
      const select=e.target.closest('select[data-zone-mode]');
      if(select)this.command(select.dataset.zoneMode,'mode',select.value);
    });
  }
  set hass(value){
    for(const [id,p] of this.pending){
      const e=value?.states?.[id];
      if(p.kind==='mode'?e?.state===p.value:e?.attributes?.temperature===p.value){
        clearTimeout(p.timer);this.pending.delete(id);this.feedback.delete(id);
      }
    }
    super.hass=value;
  }
  get hass(){return super.hass;}
  disconnectedCallback(){
    for(const p of this.pending.values())clearTimeout(p.timer);
    this.pending.clear();
  }
  unit(){return this.hass?.config?.unit_system?.temperature==='°C'?'°C':'°F';}
  num(x){return finite(x)?new Intl.NumberFormat(this.locale,{maximumFractionDigits:1}).format(x):'—';}
  zone(id){
    const e=this.entity(id),s=e?.state,a=e?.attributes??{};
    const online=Boolean(e)&&!['unavailable','unknown',''].includes(s);
    const flags=Number(a.supported_features)||0;
    const modes=Array.isArray(a.hvac_modes)?a.hvac_modes.filter(m=>Object.hasOwn(modeNames,m)):[];
    const range=online&&(s==='heat_cool'||(s==='auto'&&((flags&2)!==0||finite(a.target_temp_low)||finite(a.target_temp_high))));
    const adjustable=online&&!range&&s!=='off'&&(flags&1)!==0&&finite(a.temperature)&&finite(a.min_temp)&&finite(a.max_temp);
    const step=finite(a.target_temp_step)&&a.target_temp_step>0?a.target_temp_step:(this.unit()==='°C'?.5:1);
    const action=a.hvac_action;
    const display=!online?'Unavailable':action==='heating'?'Heating':action==='cooling'?'Cooling':
      action==='idle'&&s!=='off'?getName(s)+' · Idle':getName(s);
    return {online,a,s,modes,range,adjustable,step,display,action};
  }
  tile(z){
    const id=z.entity,x=this.zone(id),u=this.unit(),p=this.pending.has(id);
    const label=z.label||x.a.friendly_name||id;
    const icon=typeof z.icon==='string'&&/^mdi:[a-z0-9-]+$/.test(z.icon)?z.icon:'mdi:thermostat';
    const badge='<span class="desk-climate-status'+(x.action==='heating'?' is-heating':x.action==='cooling'?' is-cooling':'')+'">'+h(x.display)+'</span>';
    const measured=x.online&&finite(x.a.current_temperature)?'<strong>'+h(this.num(x.a.current_temperature))+'<small>'+u+'</small></strong>':'<strong>—</strong>';
    const name='<ha-icon icon="'+icon+'" aria-hidden="true"></ha-icon><span>'+h(label)+'</span>';
    const nameBox=x.online?this.action('detail:'+id,name,'desk-climate-name'):'<span class="desk-climate-name">'+name+'</span>';
    const step=(dir,word,btn)=>this.action('set:'+dir+':'+id,btn,'desk-climate-step',p||
      (dir==='up'?x.a.temperature>=x.a.max_temp:x.a.temperature<=x.a.min_temp))
      .replace('<button ','<button aria-label="'+word+' for '+h(label)+'" ');
    let set='<span class="desk-climate-blank">'+(x.online&&x.s==='off'?'System off':'—')+'</span>';
    if(x.adjustable)set='<div class="desk-climate-stepper">'+step('down','Lower setpoint','−')+
      '<strong>'+h(this.num(x.a.temperature))+'°</strong>'+step('up','Raise setpoint','+')+'</div>';
    if(x.range)set=this.action('detail:'+id,(finite(x.a.target_temp_low)&&finite(x.a.target_temp_high)?
      h(this.num(x.a.target_temp_low))+'°–'+h(this.num(x.a.target_temp_high))+'°':'Adjust range'),'desk-climate-range',p);
    const mode=x.online&&x.modes.length?'<select aria-label="Mode for '+h(label)+'" data-zone-mode="'+h(id)+'"'+(p?' disabled':'')+'>'+
      x.modes.map(m=>'<option value="'+m+'"'+(m===x.s?' selected':'')+'>'+h(modeNames[m])+'</option>').join('')+'</select>':'<span class="desk-climate-blank">—</span>';
    return '<section class="desk-climate-zone'+(!x.online?' is-offline':'')+'" aria-label="'+h(label)+'">'+
      '<div class="desk-climate-zone-top">'+nameBox+badge+'</div>'+
      '<div class="desk-climate-reading">'+measured+'<span>Current</span></div>'+
      '<div class="desk-climate-controls"><div><span class="desk-climate-label">Setpoint</span>'+set+'</div>'+
      '<div><span class="desk-climate-label">Mode</span>'+mode+'</div></div>'+
      '<small class="desk-climate-feedback" role="status">'+h(p?'Updating…':this.feedback.get(id)||'')+'</small></section>';
  }
  render(){
    const title=this.cfg.title||'Climate';
    return '<section class="card desk-climate" aria-label="'+h(title)+'">'+
      this.cardHeader({title,kind:'eyebrow'})+'<div class="desk-climate-grid">'+this.cfg.zones.map(z=>this.tile(z)).join('')+'</div></section>';
  }
  activate(key){
    const [kind,arg,id]=key.split(':');
    if(kind==='detail'&&this.cfg.zones.some(z=>z.entity===arg)&&this.zone(arg).online)this.moreInfo(arg);
    if(kind==='set')this.command(id,'temperature',arg);
  }
  async command(id,kind,target){
    if(!this.cfg.zones.some(z=>z.entity===id)||this.pending.has(id))return;
    const x=this.zone(id);if(!x.online||!this.hass?.callService)return;
    let value,service,data;
    if(kind==='mode'){
      if(!x.modes.includes(target)||target===x.s)return;
      value=target;service='set_hvac_mode';data={hvac_mode:value};
    }else{
      if(!x.adjustable||!['up','down'].includes(target))return;
      const direct=x.a.temperature+x.step*(target==='up'?1:-1);
      value=Number(Math.min(x.a.max_temp,Math.max(x.a.min_temp,direct)).toFixed(2));
      if(value===x.a.temperature)return;
      service='set_temperature';data={temperature:value};
    }
    const marker={kind,value};
    const stop=message=>{
      if(this.pending.get(id)!==marker)return;
      clearTimeout(marker.timer);this.pending.delete(id);this.feedback.set(id,message);this.update();
    };
    marker.timer=setTimeout(()=>stop('Change not confirmed'),sleepMs);
    this.pending.set(id,marker);this.feedback.delete(id);this.update();
    try{await this.hass.callService('climate',service,data,{entity_id:id});}
    catch{stop('Could not update');}
  }
}
const tag='harborline-ui-home-desktop-climate';
if(!customElements.get(tag))customElements.define(tag,NavyDesktopClimate);
window.customCards??=[];
if(!window.customCards.some(c=>c.type===tag))window.customCards.push({type:tag,name:'Navy Home · Desktop Climate',description:'One panel for current temperatures, setpoints, and modes.',preview:false});
