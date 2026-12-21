await customElements.whenDefined('harborline-ui-home-weather');
const NavyWeather=customElements.get('harborline-ui-home-weather');
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=()=>'<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
const homeAsset=path=>path.startsWith('data:')?path:new URL(path,import.meta.url).href;

/* Mobile alert surface: reuses the current weather card's NWS ordering and station observation rules. */
class NavyWeatherAlertBanner extends NavyWeather {
  static stylesheet = 'data:text/css;base64,Omhvc3QgeyBkaXNwbGF5OiBibG9jazsgfQo6aG9zdChbZGF0YS1hbGVydC1oaWRkZW5dKSB7IGRpc3BsYXk6IG5vbmU7IH0KYnV0dG9uLmFsZXJ0LWJhbm5lciB7CiAgLS1hbGVydC1jb2xvcjogI2ZmYWRhZDsKICAtLWFsZXJ0LXN1cmZhY2U6ICMzOTI2MmY7CiAgLS1hbGVydC1ib3JkZXI6ICM3MDQ1NGU7CiAgYm94LXNpemluZzogYm9yZGVyLWJveDsKICBwb3NpdGlvbjogcmVsYXRpdmU7CiAgZGlzcGxheTogZ3JpZDsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IDMycHggbWlubWF4KDAsMWZyKSAxNnB4OwogIGFsaWduLWl0ZW1zOiBjZW50ZXI7CiAgZ2FwOiAxMHB4OwogIHdpZHRoOiAxMDAlOwogIHBhZGRpbmc6IDEycHggMTNweDsKICBtaW4td2lkdGg6IDA7CiAgYm9yZGVyOiAxcHggc29saWQgdmFyKC0tYWxlcnQtYm9yZGVyKTsKICBib3JkZXItaW5saW5lLXN0YXJ0OiAzcHggc29saWQgdmFyKC0tYWxlcnQtY29sb3IpOwogIGJvcmRlci1yYWRpdXM6IDE0cHg7CiAgYmFja2dyb3VuZDogdmFyKC0tYWxlcnQtc3VyZmFjZSk7CiAgY29sb3I6IHZhcigtLWFsZXJ0LWNvbG9yKTsKICBmb250OiBpbmhlcml0OwogIHRleHQtYWxpZ246IHN0YXJ0OwogIGN1cnNvcjogcG9pbnRlcjsKfQpidXR0b24uYWxlcnQtYmFubmVyLmFsZXJ0LWxpZ2h0bmluZyB7IC0tYWxlcnQtY29sb3I6ICNmZmRiOWI7IC0tYWxlcnQtc3VyZmFjZTogIzM4MmYyNzsgLS1hbGVydC1ib3JkZXI6ICM2ZDU3M2I7IH0KQG1lZGlhIChwcmVmZXJzLWNvbG9yLXNjaGVtZTogbGlnaHQpIHsKICBidXR0b24uYWxlcnQtYmFubmVyIHsgLS1hbGVydC1jb2xvcjogIzlhMjczNTsgLS1hbGVydC1zdXJmYWNlOiAjZmZmMGYwOyAtLWFsZXJ0LWJvcmRlcjogI2U5YWViMjsgfQogIGJ1dHRvbi5hbGVydC1iYW5uZXIuYWxlcnQtbGlnaHRuaW5nIHsgLS1hbGVydC1jb2xvcjogIzc3NTAwNjsgLS1hbGVydC1zdXJmYWNlOiAjZmZmM2RiOyAtLWFsZXJ0LWJvcmRlcjogI2RiYmI3NzsgfQp9Ci5hbGVydC1iYW5uZXIgc3ZnIHsgZGlzcGxheTpibG9jazsgd2lkdGg6MjBweDtoZWlnaHQ6MjBweDsgZmlsbDpub25lO3N0cm9rZTpjdXJyZW50Q29sb3I7c3Ryb2tlLXdpZHRoOjEuODtzdHJva2UtbGluZWNhcDpyb3VuZDtzdHJva2UtbGluZWpvaW46cm91bmQ7IH0KLm1hcmsgewogIHdpZHRoOjMycHg7aGVpZ2h0OjMycHg7ZGlzcGxheTpncmlkO3BsYWNlLWl0ZW1zOmNlbnRlcjsKICBib3JkZXItcmFkaXVzOjlweDsKICBiYWNrZ3JvdW5kOiBjb2xvci1taXgoaW4gc3JnYixjdXJyZW50Q29sb3IgMTMlLHRyYW5zcGFyZW50KTsKfQouY29weSB7IGRpc3BsYXk6IGdyaWQ7IGdhcDogM3B4OyB9Ci5jb3B5IHN0cm9uZyB7IG92ZXJmbG93LXdyYXA6YW55d2hlcmU7IGZvbnQtc2l6ZToxNnB4OyBsaW5lLWhlaWdodDoxOXB4OyBmb250LXdlaWdodDo3NTA7IH0KLmFsZXJ0LWJhbm5lciBzbWFsbCB7IGZvbnQtc2l6ZToxMXB4OyBsaW5lLWhlaWdodDoxNXB4OyBjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpOyBvcGFjaXR5Oi45OyB9Ci5vcGVuIHN2ZyB7IHdpZHRoOjE2cHg7aGVpZ2h0OjE2cHg7IH0KLm5lYXJieSB7CiAgZ3JpZC1jb2x1bW46MS8tMTsKICBkaXNwbGF5OmdyaWQ7CiAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjE2cHggbWlubWF4KDAsMWZyKTsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgZ2FwOjhweDsKICBwYWRkaW5nOjhweCAwIDAgN3B4OwogIGJvcmRlci10b3A6MXB4IHNvbGlkIHZhcigtLWFsZXJ0LWJvcmRlcik7CiAgZm9udC1zaXplOjEycHg7CiAgbGluZS1oZWlnaHQ6MTZweDsKICBjb2xvcjojZmZkYjliOwp9Ci5uZWFyYnkgc3ZnIHsgd2lkdGg6MTVweDtoZWlnaHQ6MTVweDsgfQpAbWVkaWEocHJlZmVycy1jb2xvci1zY2hlbWU6bGlnaHQpey5uZWFyYnl7Y29sb3I6Izc3NTAwNn19CgouYWxlcnQtYmFubmVyOmZvY3VzLXZpc2libGUgeyBvdXRsaW5lOiAycHggc29saWQgdmFyKC0tYWxlcnQtY29sb3IpOyBvdXRsaW5lLW9mZnNldDogMnB4OyB9Cg==';
  static extraStylesheets = ['styles/cards/current-weather-day-night.css'];
  static cardSurface = false;
  static rows = 1;
  static getConfigElement = undefined;
  static getStubConfig() { return {nws:'sensor.harborline_example_alerts'}; }

  setConfig(cfg) { super.setConfig({...cfg,hide_forecast:true}); }
  connectedCallback() { super.connectedCallback(); this.update(); }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.gridItem?.removeAttribute('data-harborline-alert-empty');
    this.gridItem = null;
  }

  showBanner(show) {
    this.toggleAttribute('data-alert-hidden',!show);
    if (!this.isConnected) return;
    if (!this.gridItem) {
      for (let node=this; node; node=node.getRootNode()?.host) {
        const wrapper=node.closest?.('.card');
        const root=wrapper?.getRootNode();
        if (root?.host?.localName!=='hui-grid-section') continue;
        this.gridItem=wrapper;
        if (!root.querySelector('link[data-harborline-banner-grid]')) {
          const link=document.createElement('link');
          link.rel='stylesheet';
          link.href=homeAsset('data:text/css;base64,LyogUmVtb3ZlIHRoZSBlbXB0eSBncmlkIGl0ZW0sIG5vdCBqdXN0IGl0cyBjb250ZW50cy4gS2VlcCBpdCB2aXNpYmxlIHRvIHRoZSBlZGl0b3IuICovCi5jb250YWluZXI6bm90KC5lZGl0LW1vZGUpIC5jYXJkW2RhdGEtaGFyYm9ybGluZS1hbGVydC1lbXB0eV0geyBkaXNwbGF5OiBub25lOyB9Cg==');
          link.dataset.harborlineBannerGrid='';
          root.append(link);
        }
        break;
      }
    }
    this.gridItem?.toggleAttribute('data-harborline-alert-empty',!show);
  }

  alertState() {
    const w=this.weatherData();
    return {w, primary:w.alerts[0], official:w.alerts.length>0 || w.unknownAlerts,
      lightningLabel:w.lightning?.label==='Nearby lightning detected'?'Lightning nearby':'Lightning detected',
      lightning:w.lightning, lightningText:w.lightning?.detail==='WeatherFlow station'?'':w.lightning?.detail || ''};
  }
  render() {
    const {w,primary,official,lightning,lightningLabel,lightningText}=this.alertState();
    const show=official||!!lightning;
    this.showBanner(show);
    if (!show) {
      if (this.dialog.open) this.dialog.close();
      return '';
    }
    const urgent=primary?.kind==='warning';
    const title=official?primary?.title||'NWS alert active':lightningLabel;
    const more=w.alerts.length>1?'+'+(w.alerts.length-1)+' more':null;
    const meta=official?[primary?this.until(primary):'', 'National Weather Service',more].filter(Boolean).join(' · '):lightningText;
    const warn='<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="M11.1 4.8 3.2 19a1 1 0 0 0 .9 1.5h15.8a1 1 0 0 0 .9-1.5L12.9 4.8a1 1 0 0 0-1.8 0ZM12 9v4m0 3.5h.01"/></svg>';
    const bolt='<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="m13 2-8 12h6l-1 8 9-12h-6z"/></svg>';
    const body='<span class="mark">'+(official?warn:bolt)+'</span><span class="copy"><strong>'+html(title)+'</strong>'+
      (meta?'<small>'+html(meta)+'</small>':'')+'</span>'+
      '<span class="open" aria-hidden="true">'+icon('chevron')+'</span>'+
      (official&&lightning?'<span class="nearby"><span>'+bolt+'</span><span><b>'+html(lightningLabel)+'</b>'+
        (lightningText?' <small>· '+html(lightningText)+'</small>':'')+'</span></span>':'');
    return this.action('alert-banner',body,'alert-banner'+(urgent?'':' alert-lightning'));
  }
  details(key) {
    if (key!=='alert-banner') return super.details(key);
    const {official,lightning,lightningLabel,lightningText}=this.alertState();
    const nws=official?super.details('alerts').body:'';
    const observation=lightning?'<section class="wx-alert-list"><h3>'+html(lightningLabel)+'</h3>'+
      (lightningText?'<p>'+html(lightningText)+'</p>':'')+'</section>':'';
    return {title:'Weather alerts',focusHeading:true,body:nws+observation};
  }
}


const tag='harborline-ui-home-weather-alert-banner';
if(!customElements.get(tag))customElements.define(tag,NavyWeatherAlertBanner);
window.customCards??=[];
if(!window.customCards.some(card=>card.type===tag))window.customCards.push({type:tag,name:'Navy Home · Weather alert banner',description:'NWS warnings and recent lightning at a glance.',preview:false});
