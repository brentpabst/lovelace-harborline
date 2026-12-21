import { isDashboardRoute } from "./assets.mjs";
const css = new URL('../styles/theme.css', import.meta.url).href;
const rootStyles = new WeakMap();
export const styles = root => {
  if (!root || typeof root.append !== 'function') return;
  if (rootStyles.has(root) && rootStyles.get(root).parentNode === root) return rootStyles.get(root);
  const link = Object.assign(document.createElement('link'), {rel:'stylesheet',href:css});
  link.dataset.harborlineSystemStyle = '';
  root.append(link);
  rootStyles.set(root,link);
  return link;
};
const escape = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Markup slots here accept only the existing trusted renderer's icon/label fragments.
export function cardHeader(owner,{title,subtitle,kind='section',action,actionLabel,disabled=false,wholeCard=false}={},icon){
  const role=kind==='eyebrow'?'eyebrow':'section', h=role==='eyebrow'?'h3':'h2';
  const titleMarkup=title?`<${h} class="${role==='eyebrow'?'eyebrow ':''}card-header__title card-header__title--${role}" data-harborline-title="${role}">${escape(title)}</${h}>`:'';
  const button=action&&actionLabel?(wholeCard&&!disabled
    ? `<button type="button" class="card-surface__trigger" data-action="${escape(action)}" aria-label="${escape(actionLabel)}" aria-haspopup="dialog">${icon('chevron')}</button>`
    : owner.action(action,`${escape(actionLabel)} ${icon('arrow')}`,'link card-header__link',disabled)):'';
  const description=subtitle&&titleMarkup?`<div>${titleMarkup}<p class="micro">${escape(subtitle)}</p></div>`:titleMarkup;
  return description||button?`<header class="card-header" data-harborline-pattern="card-header">${description}${button}</header>`:'';
}
export function pill(owner,action,{title,titleVisual=null,subtitle='',glyph,tone='',alert='',alertLabel=''},icon){
  const copy='<span class="home-pill-copy"><strong class="home-pill-title">'+(titleVisual??escape(title))+'</strong>'+
    (subtitle?'<small class="home-pill-subtitle '+escape(tone)+'">'+escape(subtitle)+'</small>':'')+'</span>';
  const badge=alert?'<span class="home-pill-alert" aria-label="'+escape(alertLabel)+'">'+alert+'</span>':'';
  const arrow='<span class="home-pill-arrow" aria-hidden="true">'+icon('chevron')+'</span>';
  return owner.action(action,'<span class="home-pill-icon" aria-hidden="true">'+glyph+'</span>'+copy+badge+arrow,'pill home-status-pill');
}
export function drawer(dialog, enabled, dark, attachShared) {
  const active = enabled && isDashboardRoute();
  dialog.classList.toggle('harborline-detail-drawer',active);
  if(!active){dialog.querySelector(':scope > .harborline-drawer-top')?.remove();return;}
  if(typeof dark==='boolean')dialog.dataset.harborlinePalette=dark?'dark':'light';
  styles(dialog.getRootNode());
  if(!attachShared(dialog.getRootNode()))return;
  if(dialog.querySelector(':scope > .harborline-drawer-top'))return;
  const row=document.createElement('div');row.className='harborline-drawer-top';
  const close=document.createElement('button');close.type='button';close.className='harborline-drawer-dismiss';
  close.setAttribute('aria-label','Close details');close.textContent='×';
  close.onclick=()=>dialog.close();row.append(close);dialog.prepend(row);
}

const observed=new WeakSet();
export function connect(host, root, cardPattern='standard'){
 if(!root||observed.has(root))return;
 observed.add(root);
 queueMicrotask(()=>{host.dataset.harborlineSystem=cardPattern;});
 const apply=()=>{
   styles(root);
   for(const el of root.querySelectorAll('h1'))el.dataset.harborlineTitle='page';
   for(const el of root.querySelectorAll('.cycle-card, .wx-panel, #content > .card, section.agenda:not(.dialog-rows), ha-card.shell, .desk-climate, ha-card.card')) {
     el.dataset.harborlineSurface=el.matches('section.agenda')?'hero':'standard';
   }
   for(const [selector,name] of [
     ['.home-status-pill','pill'],['.wx-alert-banner, .alert-banner','alert-banner'],
     ['.cycle-fact, .wx-metric, .desk-climate-reading','metric'],
     ['.cycle-countdown-bar, .sheet-timebar, .track, .sheet-timeline','progress'],
     ['[role=tooltip], .wx-mini, svg[role=img]','trend'],
     ['[data-harborline-cycle-title],ha-card.shell h2,h2.card-title','title']
   ]) for(const e of root.querySelectorAll(selector)) e.dataset.harborlinePattern=name;
 };
 new MutationObserver(apply).observe(root,{childList:true,subtree:true});
 apply();
}

/** Presentation only; the owning feature still decides which action is valid. */
export function choiceButton({value,label,selected=false,kind='action',className=''}) {
 const attr=kind==='filter'?'data-filter':'data-action';
 const css=className?' class="'+escape(className)+'"':'';
 return '<button type="button" '+attr+'="'+escape(value)+'"'+css+' data-harborline-pattern="choice" aria-pressed="'+String(Boolean(selected))+'">'+escape(label)+'</button>';
}
