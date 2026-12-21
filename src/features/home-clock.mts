import { asset } from "../ui/assets.mjs";
import { connect } from "../ui/chrome.mjs";
const formatters = new Map();
function formats(zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, {
      date: new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long',month:'long',day:'numeric'}),
      solar: new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit',hour12:true}),
      weekday: new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short'}),
      time: new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}),
    });
  }
  return formatters.get(zone);
}
class NavyLiveHeading extends HTMLElement {
  #cfg: Record<string, any>;
  #hass: import("../types.js").HomeAssistant;
  #timer;
  #lastDate;
  #lastMinute;
  #root: ShadowRoot;
  #text;
  #styles: HTMLLinkElement;
  #heading: HTMLElement;
  #phone=matchMedia('(max-width:700px)');
  #firstPaintTimer;
  constructor() {
    super();
    this.#root=this.attachShadow({mode:'open'});
    connect(this,this.shadowRoot);
    this.#root.innerHTML=`<link rel="stylesheet" href="${asset('dashboard/styles/cards/live-heading-clock-colon.css')}">
      <header data-harborline-page-heading hidden>
        <p class="eyebrow"></p>
        <h1></h1>
        <blockquote><span class="quote"></span><span class="author"></span></blockquote>
        <div class="clock" hidden>
          <p class="date"></p>
          <div class="clock-row">
            <span class="minute"></span>
            <div class="clock-stack"><span class="seconds" aria-hidden="true"></span><span class="period"></span></div>
          </div>
          <div class="sun-times" hidden><span class="sunrise" title="Sunrise" hidden><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V2m-3 3 3-3 3 3M2 18h20M7 18a5 5 0 0 1 10 0M4 11l2 2m12 0 2-2M5 22h14"/></svg><time></time></span><span class="sunset" title="Sunset" hidden><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v6m-3-3 3 3 3-3M2 18h20M7 18a5 5 0 0 1 10 0M4 11l2 2m12 0 2-2M5 22h14"/></svg><time></time></span></div>
        </div>
      </header>`;
    this.#styles=this.#root.querySelector('link');
    this.#heading=this.#root.querySelector('header');
    this.#text=Object.fromEntries(['eyebrow','h1','.quote','.author','blockquote','.clock','.date','.minute','.seconds','.period','.sun-times','.sunrise','.sunset'].map(raw=>{
      const sel=raw==='eyebrow'?'.eyebrow':raw;
      return [raw.replace('.',''),this.#root.querySelector(sel)];
    }));
    this.#syncViewport();
    this.#styles.addEventListener('load',this.#reveal,{once:true});
    this.#styles.addEventListener('error',this.#reveal,{once:true});
  }
  #syncViewport=()=>{
    this.#text.clock.hidden=this.#phone.matches;
    this.#text.eyebrow.hidden=this.#phone.matches||!this.#cfg?.eyebrow;
  };
  #reveal=()=>{
    clearTimeout(this.#firstPaintTimer);
    this.#syncViewport();
    this.#heading.hidden=false;
  };
  setConfig(config: Record<string, any>) {
    this.#cfg={...config};
    this.#updateTitle();
    this.#text.eyebrow.textContent=config.eyebrow || '';
    this.#syncViewport();
    this.#updateQuote();
    this.#renderClock();
  }
  set hass(hass) {
    const oldZone=this.#hass?.config?.time_zone;
    this.#hass=hass;
    this.#updateTitle();
    this.#updateQuote();
    if(oldZone!==hass.config?.time_zone) this.#renderClock();
    else this.#updateSun(new Date());
  }
  connectedCallback() {
    document.addEventListener('visibilitychange',this.#tick);
    this.#phone.addEventListener('change',this.#syncViewport);
    this.#syncViewport();
    if(this.#styles.sheet)this.#reveal();
    else this.#firstPaintTimer=setTimeout(this.#reveal,850);
    this.#tick();
  }
  disconnectedCallback() {
    clearTimeout(this.#timer);
    clearTimeout(this.#firstPaintTimer);
    document.removeEventListener('visibilitychange',this.#tick);
    this.#phone.removeEventListener('change',this.#syncViewport);
  }
  #tick=()=>{
    clearTimeout(this.#timer);
    if(!this.isConnected || document.hidden) return;
    this.#renderClock();
    this.#timer=setTimeout(this.#tick,1000-(Date.now()%1000)+15);
  };
  #updateTitle() {
    const name=this.#hass?.user?.name;
    const firstName=typeof name==='string'?name.trim().split(/\s+/u)[0]:'';
    const title=firstName && this.#cfg?.greeting!==false
      ? 'Hello, '+firstName+'!'
      : this.#cfg?.title || 'Home';
    if(this.#text.h1.textContent!==title) this.#text.h1.textContent=title;
  }
  #updateQuote() {
    const attr=this.#hass?.states[this.#cfg?.quote_entity || '']?.attributes;
    const quote=attr?.[this.#cfg?.quote_attribute || 'q'] || '';
    const author=attr?.[this.#cfg?.author_attribute || 'a'] || '';
    this.#text.blockquote.hidden=!quote;
    if(this.#text.quote.textContent!==quote) this.#text.quote.textContent=quote;
    const attribution=author?'— '+author:'';
    if(this.#text.author.textContent!==attribution) this.#text.author.textContent=attribution;
    this.#text.author.hidden=!attribution;
  }
  #updateSun(now) {
    const source=this.#hass?.states?.[this.#cfg?.sun_entity];
    const attrs=source && !['unavailable','unknown'].includes(source.state)?source.attributes:null;
    const fmt=formats(this.#hass?.config?.time_zone);
    let visible=false;
    for(const [kind,key] of [['sunrise','next_rising'],['sunset','next_setting']]){
      const row=this.#text[kind], time=row.querySelector('time');
      const stamp=attrs?.[key], event=new Date(typeof stamp==='string'?stamp:NaN);
      row.hidden=!Number.isFinite(+event) || +event<+now;
      if(row.hidden) continue;
      visible=true;
      const label=fmt.date.format(now)===fmt.date.format(event)?'':fmt.weekday.format(event)+' ';
      const value=label+fmt.solar.format(event);
      if(time.textContent!==value) time.textContent=value;
      time.dateTime=event.toISOString();
      time.setAttribute('aria-label',(kind==='sunrise'?'Sunrise: ':'Sunset: ')+value);
    }
    this.#text['sun-times'].hidden=!visible;
  }
  #renderClock() {
    const now=new Date();
    const fmt = formats(this.#hass?.config?.time_zone);
    const parts=Object.fromEntries(fmt.time.formatToParts(now).map(({type,value})=>[type,value]));
    const minute=parts.hour+':'+parts.minute, date=fmt.date.format(now);
    if(this.#lastDate!==date) { this.#text.date.textContent=date; this.#lastDate=date; }
    if(this.#lastMinute!==minute) { this.#text.minute.textContent=minute; this.#lastMinute=minute; }
    this.#text.seconds.textContent=':'+parts.second;
    this.#updateSun(now);
    if(this.#text.period.textContent!==parts.dayPeriod) this.#text.period.textContent=parts.dayPeriod;
  }
  static getStubConfig() { return {title:'Home',eyebrow:'Household overview'}; }
  getGridOptions(){return {columns:'full',rows:'auto'};}
}
if(!customElements.get('harborline-ui-live-heading')) customElements.define('harborline-ui-live-heading',NavyLiveHeading);
window.customCards ??= [];
if(!window.customCards.some(({type})=>type==='harborline-ui-live-heading')) window.customCards.push({type:'harborline-ui-live-heading',name:'Navy Home · Live Heading',description:'Heading, optional quote and a live clock in Home Assistant’s timezone.'});
