import { styles, connect } from './ui/chrome.mjs';
const mapping={
 'harborline-page':{home:'harborline-ui-live-heading',security:'harborline-ui-security-navigation',weather:'harborline-ui-station-heading',appliances:'harborline-page-heading',section:'harborline-ui-home-section-title'},
 'harborline-weather-feature':{glimpse:'harborline-ui-home-weather',local:'harborline-ui-station-local'},
 'harborline-hockey-feature':{pill:'harborline-ui-home-team-tracker',card:'harborline-ui-home-team-scoreboard'}
};
interface VariantOptions {
  presentation: string;
  title?: string;
  [option: string]: unknown;
}
interface InnerCard extends HTMLElement {
  setConfig(config: VariantOptions): void;
  hass: import("./types.js").HomeAssistant;
  getCardSize?(): number;
  getGridOptions?(): object;
}
class VariantCard extends HTMLElement {
  declare static variants: Record<string, string>;
  declare static getConfigElement?: () => HTMLElement;
  declare static getStubConfig?: () => VariantOptions;
  declare component: string;
  declare inner: InnerCard;
  declare _hass: import("./types.js").HomeAssistant;
  constructor(){super();this.attachShadow({mode:'open'});}
  setConfig(config: VariantOptions){
    if(!Object.hasOwn((this.constructor as typeof VariantCard).variants,config.presentation))throw Error('Choose a supported Harborline presentation.');
    const component=(this.constructor as typeof VariantCard).variants[config.presentation];
    if(component!==this.component || !this.inner){
      this.component=component;
      this.shadowRoot.replaceChildren();
      if(component && !customElements.get(component))throw Error('Harborline presentation not loaded: '+component);
      this.inner=document.createElement(component || 'h1') as InnerCard;
      if(!component)this.inner.dataset.harborlineTitle='page';
      this.shadowRoot.append(this.inner);
      if(config.presentation==='appliances' && this.inner.shadowRoot)connect(this.inner,this.inner.shadowRoot);
      styles(this.shadowRoot);
    }
    if(component)this.inner.setConfig(config);
    else this.inner.textContent=config.title||'Appliances';
    if(component&&this._hass)this.inner.hass=this._hass;
  }
  get hass(){return this._hass;}
  set hass(value){this._hass=value;if(this.component&&this.inner)this.inner.hass=value;}
  getCardSize(){return this.inner?.getCardSize?.()??1;}
  getGridOptions(){return this.inner?.getGridOptions?.()??{columns:12,rows:'auto'};}
}
export function registerVariants(){
 for(const [tag,variants] of Object.entries(mapping)){
   if(customElements.get(tag))continue;
   class Presentation extends VariantCard {static variants=variants;}
   if(tag==="harborline-weather-feature"){
     Presentation.getConfigElement=()=>(customElements.get((variants as typeof mapping["harborline-weather-feature"]).glimpse) as typeof VariantCard).getConfigElement();
     Presentation.getStubConfig=()=>({presentation:"glimpse",entity:"weather.harborline_example"});
   }
   customElements.define(tag,Presentation);
 }
}

await Promise.all([...new Set(Object.values(mapping).flatMap(Object.values))].map(tag=>customElements.whenDefined(tag)));
registerVariants();
