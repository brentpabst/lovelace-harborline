import { asset } from "../ui/assets.mjs";
import { attachHarborlineCardType } from "../ui/drawers.mjs";
import { connect } from "../ui/chrome.mjs";
const cssUrl = "data:text/css;base64,Omhvc3R7ZGlzcGxheTpibG9jaztjb250YWluZXItdHlwZTppbmxpbmUtc2l6ZX0KLnNoZWxsey0tY2FtLWJnOiMxODIxMzA7LS1jYW0tbGluZTp2YXIoLS1kaXZpZGVyLWNvbG9yLCM0MzUzNmIpOy0tY2FtLWluazp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IsI2U4ZjBmYik7LS1jYW0tbXV0ZWQ6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IsI2FmYzFkNyk7Y29sb3I6dmFyKC0taGFyYm9ybGluZS11aS1pbmssdmFyKC0tY2FtLWluaykpO3BhZGRpbmc6MTZweDtib3JkZXI6MXB4IHNvbGlkIHZhcigtLWhhcmJvcmxpbmUtdWktbGluZSx2YXIoLS1jYW0tbGluZSkpO2JvcmRlci1yYWRpdXM6dmFyKC0taGFyYm9ybGluZS11aS1yYWRpdXMtY2FyZCwyMnB4KTtiYWNrZ3JvdW5kOnZhcigtLWhhcmJvcmxpbmUtdWktc3VyZmFjZSx2YXIoLS1jYXJkLWJhY2tncm91bmQtY29sb3IpKTtib3gtc2hhZG93Om5vbmV9Ci5oZWFkLC5mb290e2Rpc3BsYXk6ZmxleDthbGlnbi1pdGVtczpjZW50ZXI7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47Z2FwOjEycHh9Ci5oZWFke21hcmdpbi1ib3R0b206MTJweH0KLmhlYWQgaDJ7Zm9udC1zaXplOjEzcHg7bGluZS1oZWlnaHQ6MS4yO2ZvbnQtd2VpZ2h0OjUwMDtsZXR0ZXItc3BhY2luZzouMDQ1ZW07dGV4dC10cmFuc2Zvcm06dXBwZXJjYXNlO21hcmdpbjowO2NvbG9yOnZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50LHZhcigtLWNhbS1tdXRlZCkpfQouZm9vdHtjb2xvcjp2YXIoLS1jYW0tbXV0ZWQpO2ZvbnQtc2l6ZToxMnB4fQouZmVhdHVyZXthc3BlY3QtcmF0aW86Mi42NTtwb3NpdGlvbjpyZWxhdGl2ZTtib3JkZXItcmFkaXVzOjExcHg7b3ZlcmZsb3c6aGlkZGVuO2JhY2tncm91bmQ6dmFyKC0tY2FtLWJnKTtib3JkZXI6MXB4IHNvbGlkICM1Mzc5OWV9Ci5mZWVkLC5mZWVkPiosLnN0aWxse3dpZHRoOjEwMCU7aGVpZ2h0OjEwMCU7ZGlzcGxheTpibG9ja30KLmZlZWQgaHVpLXBpY3R1cmUtZW50aXR5LWNhcmR7LS1oYS1jYXJkLWJvcmRlci13aWR0aDowOy0taGEtY2FyZC1ib3JkZXItcmFkaXVzOjB9Ci5zdGlsbCwudGh1bWJ7b2JqZWN0LWZpdDpjb3Zlcn0KLnRhZywubmFtZXtwb3NpdGlvbjphYnNvbHV0ZTtsZWZ0OjlweDtjb2xvcjojZWRmNWZmO21hcmdpbjowO3BvaW50ZXItZXZlbnRzOm5vbmV9Ci50YWd7dG9wOjhweDtwYWRkaW5nOjRweCA3cHg7Ym9yZGVyLXJhZGl1czo1cHg7YmFja2dyb3VuZDojMTYzMTQ5ZTg7Zm9udC1zaXplOjEwcHg7dGV4dC10cmFuc2Zvcm06dXBwZXJjYXNlO2xldHRlci1zcGFjaW5nOi4wNDVlbX0KLm5hbWV7Ym90dG9tOjA7bGVmdDowO3JpZ2h0OjA7cGFkZGluZzoxNnB4IDEwcHggOXB4O2JhY2tncm91bmQ6bGluZWFyLWdyYWRpZW50KHRyYW5zcGFyZW50LCMxMDE3MjNlOCk7Zm9udC1zaXplOjEzcHg7Zm9udC13ZWlnaHQ6NjAwfQouY2hvaWNlc3tkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOnJlcGVhdCgzLG1pbm1heCgwLDFmcikpO2dhcDo5cHg7bWFyZ2luLXRvcDo5cHh9Ci5jaG9pY2UsLnJlc3VtZXtjdXJzb3I6cG9pbnRlcjtjb2xvcjp2YXIoLS1jYW0taW5rKTtmb250OmluaGVyaXR9Ci5jaG9pY2V7cG9zaXRpb246cmVsYXRpdmU7ZGlzcGxheTpncmlkO2FsaWduLWNvbnRlbnQ6ZW5kO292ZXJmbG93OmhpZGRlbjttaW4taGVpZ2h0OjQ0cHg7YXNwZWN0LXJhdGlvOjEuNztiYWNrZ3JvdW5kOnZhcigtLWNhbS1iZyk7Ym9yZGVyOjFweCBzb2xpZCB2YXIoLS1jYW0tbGluZSk7Ym9yZGVyLXJhZGl1czoxMHB4O3RleHQtYWxpZ246c3RhcnQ7cGFkZGluZzo4cHh9Ci5jaG9pY2VbYXJpYS1wcmVzc2VkPXRydWVde2Rpc3BsYXk6bm9uZX0KLmNob2ljZTpmb2N1cy12aXNpYmxlLC5yZXN1bWU6Zm9jdXMtdmlzaWJsZXtvdXRsaW5lOjJweCBzb2xpZCB2YXIoLS1wcmltYXJ5LWNvbG9yLCM3OGE4ZGIpO291dGxpbmUtb2Zmc2V0OjJweH0KLnRodW1ie3Bvc2l0aW9uOmFic29sdXRlO2luc2V0OjA7d2lkdGg6MTAwJTtoZWlnaHQ6MTAwJTtwb2ludGVyLWV2ZW50czpub25lfQoudGh1bWI6bm90KFtzcmNdKSwuc3RpbGw6bm90KFtzcmNdKXt2aXNpYmlsaXR5OmhpZGRlbn0KLmxhYmVsLC5jaG9pY2Utc3RhdHVze3Bvc2l0aW9uOnJlbGF0aXZlO3otaW5kZXg6MTtkaXNwbGF5OmJsb2NrO2NvbG9yOiNlZGY1ZmY7dGV4dC1zaGFkb3c6MCAxcHggNXB4ICMwMDAsMCAxcHggOHB4ICMwMDB9Ci5sYWJlbHtmb250LXNpemU6MTJweDtmb250LXdlaWdodDo2NTB9Ci5jaG9pY2Utc3RhdHVze2ZvbnQtc2l6ZToxMHB4fQouZm9vdHttYXJnaW4tdG9wOjEwcHg7ZmxleC13cmFwOndyYXB9Ci5yZXN1bWV7YmFja2dyb3VuZDp0cmFuc3BhcmVudDtib3JkZXI6MXB4IHNvbGlkIHZhcigtLWNhbS1saW5lKTtib3JkZXItcmFkaXVzOjdweDtwYWRkaW5nOjRweCA4cHg7Zm9udC1zaXplOjExcHh9Ci5yZXN1bWVbaGlkZGVuXXtkaXNwbGF5Om5vbmV9CkBjb250YWluZXIobWF4LXdpZHRoOjQ4MHB4KXsKIC5zaGVsbHtwYWRkaW5nOjEycHh9CiAuZmVhdHVyZXthc3BlY3QtcmF0aW86MTYvOC42fQogLmNob2ljZXN7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOnJlcGVhdCg0LG1pbm1heCgwLDFmcikpO2dhcDo1cHh9CiAuY2hvaWNlLC5jaG9pY2VbYXJpYS1wcmVzc2VkPXRydWVde2Rpc3BsYXk6Z3JpZDtwbGFjZS1pdGVtczpjZW50ZXI7dGV4dC1hbGlnbjpjZW50ZXI7cGFkZGluZzo0cHg7YXNwZWN0LXJhdGlvOmF1dG87YmFja2dyb3VuZDp2YXIoLS1jYXJkLWJhY2tncm91bmQtY29sb3IsIzI2MzQ0Nyl9CiAuY2hvaWNlW2FyaWEtcHJlc3NlZD10cnVlXXtjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpO2JhY2tncm91bmQ6dmFyKC0taGFyYm9ybGluZS11aS10aW50LHZhcigtLXNlY29uZGFyeS1iYWNrZ3JvdW5kLWNvbG9yKSk7Ym9yZGVyLWNvbG9yOnZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50LHZhcigtLXByaW1hcnktY29sb3IpKX0KIC50aHVtYiwuY2hvaWNlLXN0YXR1c3tkaXNwbGF5Om5vbmV9CiAubGFiZWx7Y29sb3I6aW5oZXJpdDt0ZXh0LXNoYWRvdzpub25lfQogLmZvb3Q+c3BhbntkaXNwbGF5Om5vbmV9Cn0KCkBjb250YWluZXIobWluLXdpZHRoOjY0MHB4KXsuY2hvaWNlczpoYXMoPiA6bnRoLWNoaWxkKDYpKXtncmlkLXRlbXBsYXRlLWNvbHVtbnM6cmVwZWF0KDUsbWlubWF4KDAsMWZyKSk7fX0K";
const escape = (v) => String(v ?? "").replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id = (value, domain) => typeof value === "string" && new RegExp("^"+domain+"\\.[a-z0-9_]+$").test(value);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const available = (state) => state && !["unavailable", "unknown", "off"].includes(state.state);
const list = (c) => Array.isArray(c) ? c : [];
class HarborlineSecurityCameras extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    connect(this,this.shadowRoot);
    this.serial = 0;
    this.manual = false;
    this.ranking = [];
    this.paused = false;
    this.views = new Map();
  }
  setConfig(config) {
    const keys = new Set();
    const entries = list(config.cameras).map((x)=> typeof x === "string" ? {entity:x} : x).filter((x)=> {
      if (!id(x?.entity,"camera") || keys.has(x.entity)) return false;
      keys.add(x.entity); return true;
    }).map((x)=>({
      entity:x.entity, name:x.name,
      motion:list(Array.isArray(x.motion)?x.motion:[x.motion]).filter((k)=>id(k,"binary_sensor")),
      detections:list(x.detections).map((d)=> typeof d==="string"?{entity:d,label:"Detection"}:d)
        .filter((d)=>id(d?.entity,"binary_sensor")||id(d?.entity,"event"))
        .map((d)=>({entity:d.entity,label:d.label,labels:d.labels,priority:d.priority === "ring" ? 3 : 2}))
    }));
    if (!entries.length) throw new Error("Configure at least one camera entity.");
    this.entries = entries;
    this.config = config;
    this.manual = false;
    this.active = null;
    this.paused = false;
    this.build();
    this.update();
  }
  getCardSize() { return 5; }
  getGridOptions() { return {columns:12,min_columns:6,rows:"auto"}; }
  set hass(value) { this._hass = value; this.toggleAttribute("harborline-ui-dark",value?.themes?.darkMode===true); this.update(); }
  connectedCallback() {
    if (!this.visibility) this.visibility = () => this.update();
    customElements.whenDefined("harborline-ui-home-calendar").then(()=>attachHarborlineCardType(this.shadowRoot));
    document.addEventListener("visibilitychange",this.visibility);
    this.observer = new IntersectionObserver(([e])=>{
      this.visible = e.isIntersecting;
      this.update();
    });
    this.observer.observe(this);
    this.update();
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    document.removeEventListener("visibilitychange",this.visibility);
    clearTimeout(this.timer);
    this.visible = false;
    this.stopFeed();
  }
  build() {
    this.stopFeed();
    const style = el("link");
    style.rel = "stylesheet";
    style.href = cssUrl;
    const card = el("ha-card","shell");
    const head = el("header","head");
    const title = el("h2","",this.config.title || "Exterior cameras");
    head.append(title);
    const feature = el("div","feature");
    feature.tabIndex = -1;
    this.feature = feature;
    this.feedMount = el("div","feed");
    this.featureStatus = el("p","tag");
    this.featureName = el("p","name");
    feature.append(this.feedMount,this.featureStatus,this.featureName);
    const choices=el("div","choices");
    choices.setAttribute("aria-label","Choose a camera");
    choices.setAttribute("role","group");
    this.views = new Map();
    for (const camera of this.entries) {
      const option = el("button","choice");
      option.type = "button";
      const image = el("img","thumb");
      image.alt = "";
      const label = el("span","label");
      const status = el("span","choice-status");
      option.append(image,label,status);
      option.addEventListener("click",(event)=> {
        this.select(camera.entity);
        if (event.detail===0 && !option.getClientRects().length) this.feature.focus();
      });
      this.views.set(camera.entity,{option,image,label,status});
      choices.append(option);
    }
    this.resume = el("button","resume","Resume automatic selection");
    this.resume.type = "button";
    this.resume.addEventListener("click",()=>{this.manual=false;this.update();});
    const foot=el("div","foot");
    foot.append(el("span","","Choose a camera to open its live feed"),this.resume);
    card.append(head,feature,choices,foot);
    const base=el("link");base.rel="stylesheet";base.href=asset('dashboard/styles/cards/base-refined.css');
    this.shadowRoot.replaceChildren(base,style,card);
    customElements.whenDefined("harborline-ui-home-calendar").then(()=>attachHarborlineCardType(this.shadowRoot));
  }
  state(e) { return this._hass?.states?.[e]; }
  label(c) { return c.name || this.state(c.entity)?.attributes?.friendly_name || c.entity.slice(7).replaceAll("_"," "); }
  rank(c) {
    const now=Date.now();
    const cfgWindow=Number(this.config.event_hold_seconds??40);
    const eventWindow=1000*(Number.isFinite(cfgWindow)?Math.max(5,Math.min(300,cfgWindow)):40);
    const newest=(items)=>items.sort((l,r)=>r.priority-l.priority||r.time-l.time)[0];
    const signal=(d)=> {
      const s=this.state(d.entity);
      if (d.entity.startsWith("event.")) {
        const time=Date.parse(s?.state);
        if (!Number.isFinite(time)||time>now+3000||now-time>eventWindow) return null;
        const kind=String(s?.attributes?.event_type??"");
        const ring=d.priority===3 || /doorbell|^ring$/.test(kind);
        const mapped=d.labels && Object.hasOwn(d.labels,kind)?d.labels[kind]:undefined;
        const word=/^[a-z][a-z0-9_ -]{0,24}$/i.test(kind)?kind[0].toUpperCase()+kind.slice(1).replaceAll("_"," "):"Detection";
        return {label:mapped||d.label||(ring?"Doorbell rang":word),time,priority:ring?3:2,expires:time+eventWindow};
      }
      return s?.state==="on" ? {label:d.label||"Detection",time:Date.parse(s.last_changed)||0,priority:d.priority} : null;
    };
    return newest([...c.detections,...c.motion.map((entity)=>({entity,label:"Motion",priority:1}))].map(signal).filter(Boolean)) ?? {label:"",priority:0,time:0};
  }
  select(entity) {
    this.active=entity;
    this.manual=true;
    this.update();
  }
  // Keep the native player mounted on state updates. Only replace on camera change or hiding.
  stopFeed() {
    this.serial++;
    this.liveEntity = null;
    this.liveCard = null;
    this.feedMount?.replaceChildren();
  }
  snapshot(camera, image) {
    const picture=this.state(camera.entity)?.attributes?.entity_picture;
    if (typeof picture==="string" && picture.startsWith("/api/camera_proxy/")) {
      if (image.getAttribute("src")!==picture) image.setAttribute("src",picture);
    } else image.removeAttribute("src");
  }
  setFeed(camera, allowLive) {
    if (this.liveEntity===camera.entity && this.liveMode===allowLive) {
      if (this.liveCard) this.liveCard.hass=this._hass;
      if (this.still?.isConnected) this.snapshot(camera,this.still);
      return;
    }
    this.stopFeed();
    this.liveEntity=camera.entity;
    this.liveMode=allowLive;
    this.still=el("img","still");
    this.still.alt=this.label(camera);
    this.snapshot(camera,this.still);
    this.feedMount.append(this.still);
    if (!allowLive) return;
    const serial=this.serial;
    void (async()=>{
      try {
        const helpers=await window.loadCardHelpers();
        if (serial!==this.serial || !this.isConnected) return;
        const native=helpers.createCardElement({
          type:"picture-entity",entity:camera.entity,camera_image:camera.entity,
          camera_view:"live",show_name:false,show_state:false,
          tap_action:{action:"none"},hold_action:{action:"none"},double_tap_action:{action:"none"}
        });
        native.hass=this._hass;
        this.liveCard=native;
        this.feedMount.replaceChildren(native);
      } catch { /* Keep the last available snapshot when native player cannot be loaded. */ }
    })();
  }
  update() {
    if (!this.entries?.length || !this._hass) return;
    const ranks=this.entries.map((c,index)=>({c,index,...this.rank(c)}));
    const ordered=ranks.filter(({c})=>available(this.state(c.entity)));
    const preferred=ordered.filter((r)=>r.priority).sort((l,r)=>r.priority-l.priority||r.time-l.time||l.index-r.index)[0]
      ?? ordered[0] ?? ranks[0];
    const now=Date.now();
    const manual=this.manual;
    clearTimeout(this.timer);
    const expiry=Math.min(...ranks.map((r)=>r.expires??Infinity));
    if (this.isConnected && Number.isFinite(expiry)) this.timer=setTimeout(()=>this.update(),Math.max(20,expiry-now+20));
    const automatic=this.config.auto_select!==false;
    if (!this.active || (automatic&&!manual)) this.active=preferred.c.entity;
    const selected=ranks.find((r)=>r.c.entity===this.active)??preferred;
    for (const r of ranks) {
      const {option,image,label,status}=this.views.get(r.c.entity);
      const isActive=r.c.entity===this.active;
      option.setAttribute("aria-pressed",String(isActive));
      label.textContent=this.label(r.c);
      const canView=available(this.state(r.c.entity));
      status.textContent=canView ? r.label : "Unavailable";
      this.snapshot(r.c,image);
    }
    this.featureName.textContent=this.label(selected.c);
    const canView=available(this.state(selected.c.entity));
    this.featureStatus.textContent=canView ? (selected.label ? selected.priority===3 ? selected.label : selected.label+" detected" : "Camera view") : "Camera unavailable";
    this.resume.hidden=!manual || !automatic;
    if (this.isConnected) this.setFeed(selected.c,Boolean(canView && (Number(this.state(selected.c.entity)?.attributes?.supported_features)&2) && this.visible===true && !document.hidden));
  }
}
if (!customElements.get("harborline-security-cameras")) customElements.define("harborline-security-cameras",HarborlineSecurityCameras);
window.customCards ??= [];
if (!window.customCards.some((c)=>c.type==="harborline-security-cameras")) window.customCards.push({
  type:"harborline-security-cameras",name:"Harborline Security Cameras",description:"Featured exterior stream and camera selectors."
});
