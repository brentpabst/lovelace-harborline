/* Desktop Team Tracker shares the mobile pill's data, logo validation and details dialog. */
await customElements.whenDefined('harborline-ui-home-team-tracker');
const TeamTracker=customElements.get('harborline-ui-home-team-tracker');
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hex=value=>typeof value==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value);
const chroma=value=>{
  let rgb=value.slice(1);
  if(rgb.length===3)rgb=[...rgb].map(c=>c+c).join('');
  const nums=[0,2,4].map(i=>parseInt(rgb.slice(i,i+2),16));
  return Math.max(...nums)-Math.min(...nums);
};
function colorFor(owner,team,palette){
  if(owner.cfg.team_colors===false)return null;
  const override=owner.cfg.color_overrides?.[team.abbr];
  if(hex(override))return override;
  const colors=Array.isArray(palette)?palette.filter(hex):[];
  return colors.find(c=>chroma(c)>24)||null;
}
function teamPanel(owner,team,score,color,role){
  const logo=owner.logoURL(team.logo);
  const rail=color?'<svg width="3" height="100" class="scoreboard-accent" viewBox="0 0 3 100" preserveAspectRatio="none" aria-hidden="true"><rect width="3" height="100" fill="'+html(color)+'" rx="1"/></svg>':'';
  const wash=color?'<svg width="100%" height="130" class="scoreboard-art" viewBox="0 0 160 130" preserveAspectRatio="none" aria-hidden="true">'+
    '<path class="scoreboard-color-field" fill="'+html(color)+'" d="M0 0H160V53C127 46 108 60 87 74C62 92 40 105 0 105Z"/>'+
    '<path class="scoreboard-color-band" fill="'+html(color)+'" d="M0 78C61 78 94 20 160 27V36C99 29 65 87 0 87Z"/>'+
    '<path class="scoreboard-color-rule" stroke="'+html(color)+'" d="M0 91C66 91 98 33 160 40M0 106C65 105 102 47 160 54"/></svg>':'';
  const image=logo?'<img class="team-logo" width="54" height="54" src="'+html(logo)+'" alt="" referrerpolicy="no-referrer">':'';
  const watermark=logo?'<img class="team-logo scoreboard-watermark" width="96" height="96" src="'+html(logo)+'" alt="" aria-hidden="true" referrerpolicy="no-referrer">':'';
  return '<div class="scoreboard-side">'+wash+watermark+rail+
    (role?'<span class="scoreboard-role">'+html(role)+'</span>':'')+
    '<div class="scoreboard-team-logo">'+image+
    '<span class="scoreboard-logo-fallback" aria-hidden="true">'+html(team.abbr)+'</span></div>'+
    '<div class="scoreboard-team-name"><strong>'+html(team.name||team.abbr)+'</strong>'+
    (team.name&&team.abbr!==team.name?'<small>'+html(team.abbr)+'</small>':'')+'</div>'+
    (score!==undefined?'<strong class="scoreboard-score" aria-label="'+html(team.abbr+' '+score)+'">'+html(score)+'</strong>':'')+'</div>';
}
const snapshots=new WeakMap();
const shotCount=x=>/^[0-9]{1,3}$/.test(String(x??''))?Number(x):null;
function liveStatus(owner,g,a){
  if(g.label!=='Live'||a.sport!=='hockey'){
    clearTimeout(snapshots.get(owner)?.timer);snapshots.delete(owner);return '';
  }
  const event=String(a.event_id||a.date||g.matchup);
  let s=snapshots.get(owner);
  if(!s||s.event!==event){clearTimeout(s?.timer);s={event};snapshots.set(owner,s);}
  const now=Date.now();
  const clock=String(a.clock??'');
  const m=clock.match(/^(\d{1,2}):([0-5]\d)(?:\s|$)/);
  const seconds=m?60*Number(m[1])+Number(m[2]):null;
  const period=Number(a.quarter);
  const play=typeof a.last_play==='string'?a.last_play.trim():'';
  const state=owner.entity(owner.cfg.entity);
  const last=Date.parse(String(a.last_update??'').replace(' ','T'));
  const freshness=Number.isFinite(last)?last:Date.parse(state?.last_updated??'');
  const isFresh=Number.isFinite(freshness)&&now-freshness<45_000&&freshness<=now+5000;
  if(s.clock!==clock||s.period!==period||s.play!==play){
    const moving=seconds!==null&&s.seconds!=null&&period===s.period&&seconds<s.seconds;
    if(moving)s.movingUntil=now+18_000;
    else if(seconds!==s.seconds||period!==s.period)s.movingUntil=0;
    if(moving&&play===s.play&&s.seconds!==seconds)s.oldStopPlay=play;
    else if(play!==s.play)s.oldStopPlay='';
    Object.assign(s,{clock,period,seconds,play});
  }
  const breakText=/\b(?:intermission|end of (?:the )?(?:(?:first|second|third|1st|2nd|3rd|\d+(?:st|nd|rd|th))\s+)?period|end (?:of )?(?:1st|2nd|3rd))\b/i;
  const timeoutPlay=/^(?:(?:team|official|tv|media)\s+)?(?:timeout|time out)(?:\s*[-–:]|\s*$)/i;
  const intermission=breakText.test(clock)||((seconds===0||seconds===null)&&breakText.test(play));
  const timeout=/\b(?:timeout|time out)\b/i.test(clock)||(timeoutPlay.test(play)&&play!==s.oldStopPlay);
  const label=!isFresh?'':intermission?'Intermission':timeout?'Paused':s.movingUntil>now?'Running':'';
  const deadline=Math.min(freshness+45_000,label==='Running'?s.movingUntil:Infinity);
  if(label&&deadline>now&&s.deadline!==deadline){
    clearTimeout(s.timer);s.deadline=deadline;
    s.timer=setTimeout(()=>{s.deadline=undefined;if(owner.isConnected)owner.update();},deadline-now+15);
  }
  return label?'<span class="scoreboard-clock-state '+(label==='Running'?'scoreboard-clock-running':'')+'"><span aria-hidden="true"></span>'+label+'</span>':'';
}
function shotsBar(owner,g,a,colors,{modal=false}={}){
  if(a.sport!=='hockey'||(g.label!=='Live'&&!(modal&&g.label==='Final')))return '';
  const counts=[shotCount(a.team_shots_on_target),shotCount(a.opponent_shots_on_target)];
  if(counts.some(c=>c===null))return '';
  const state=snapshots.get(owner)??{};
  const total=counts[0]+counts[1];
  const split=total?100*counts[0]/total:50;
  const now=Date.now();
  if(state.shots!==split){state.from=state.shots;state.shots=split;state.shotTime=now;}
  const from=state.from;
  const motion=from!==undefined&&now-state.shotTime<650&&!globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease=(attribute,prev,next)=>motion?'<animate attributeName="'+attribute+'" from="'+prev+'" to="'+next+'" dur=".55s" calcMode="spline" keyTimes="0;1" keySplines=".22 .75 .28 1" />':'';
  const [left,right]=g.teams;
  const a11y=left.abbr+' '+counts[0]+', '+right.abbr+' '+counts[1];
  return '<div class="scoreboard-shots" role="group" aria-label="Shots on goal: '+html(a11y)+'">'+
    '<div class="scoreboard-shots-label" aria-hidden="true"><strong>'+counts[0]+'</strong><span>Shots on goal</span><strong>'+counts[1]+'</strong></div>'+
    '<svg width="100" height="5" viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true">'+
    (total?'<rect width="'+split+'" height="5" fill="'+html(colors[0]||'currentColor')+'">'+ease('width',from,split)+'</rect>'+
    '<rect x="'+split+'" width="'+(100-split)+'" height="5" fill="'+html(colors[1]||'currentColor')+'">'+ease('x',from,split)+ease('width',100-from,100-split)+'</rect>':'')+'</svg></div>';
}
function board(owner,g,{modal=false}={}){
  const a=owner.entity(owner.cfg.entity)?.attributes??{};
  const detail=[a.league,g.label,g.label==='Upcoming'?(g.when||g.subtitle):g.clock].filter(Boolean).join(' · ');
  const scores=g.score?g.score.split('–'):[];
  const palettes=[a.team_colors,a.opponent_colors];
  const roles=a.team_homeaway==='away'?['Away','Home']:a.team_homeaway==='home'?['Home','Away']:[];
  const colors=g.teams.map((team,i)=>colorFor(owner,team,palettes[i]));
  const sides=g.teams.map((team,i)=>teamPanel(owner,team,scores[i],colors[i],roles[i]));
  const status=liveStatus(owner,g,a);
  return '<div class="scoreboard-status"><span class="'+(g.label==='Live'?'scoreboard-live':'')+'">'+html(detail)+'</span>'+status+'</div>'+
    '<div class="scoreboard-matchup">'+sides.join('<span class="scoreboard-versus"><span>'+html(g.separator)+'</span></span>')+'</div>'+
    shotsBar(owner,g,a,colors,{modal});
}
function channels(g){return typeof g.network==='string'?g.network.split('/').map(x=>x.trim()).filter(Boolean):[];}
// TeamTracker supplies names, not stream URLs. Only link verified official destinations.
const watchDestinations=new Map([
  ['espn+',['https://www.espn.com/watch/','ESPN watch hub']]
]);
const watchLink=(label,url,description)=>'<a class="scoreboard-watch-link" href="'+html(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="'+
  html(label+': '+description+' (opens in a new tab)')+'">'+html(label)+'</a>';
function watchLinks(g){
  return channels(g).map(name=>{
    const known=watchDestinations.get(name.toLowerCase());
    return known?watchLink(name,known[0],known[1]):html(name);
  }).join('<span aria-hidden="true"> · </span>');
}
function espnGameURL(value){
  if(typeof value!=='string')return null;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||!['www.espn.com','espn.com'].includes(url.hostname)||url.username||url.password||url.port)return null;
    if(!/^\/[a-z0-9-]{2,30}\/(?:game|match)\/_\/gameId\/[0-9]{1,16}(?:\/[a-z0-9-]+)?\/?$/i.test(url.pathname))return null;
    return 'https://www.espn.com'+url.pathname;
  }catch{return null;}
}
class NavyTeamScoreboard extends TeamTracker {
  static stylesheet='data:text/css;base64,LnNjb3JlYm9hcmQgewogIGNvbnRhaW5lci10eXBlOiBpbmxpbmUtc2l6ZTsKICBwYWRkaW5nOiAxNnB4IDE4cHg7CiAgb3ZlcmZsb3c6IGhpZGRlbjsKfQouc2NvcmVib2FyZC1zdGF0dXMgewogIG1hcmdpbjogOXB4IDAgMTJweDsKICBjb2xvcjogdmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpOwogIGZvbnQtc2l6ZTogMTJweDsKICBmb250LXdlaWdodDogNjUwOwogIGxpbmUtaGVpZ2h0OiAxLjM1Owp9Ci5zY29yZWJvYXJkLWxpdmU6OmJlZm9yZSB7CiAgZGlzcGxheTppbmxpbmUtYmxvY2s7CiAgd2lkdGg6NnB4OwogIGhlaWdodDo2cHg7CiAgYm9yZGVyLXJhZGl1czo1MCU7CiAgYmFja2dyb3VuZDp2YXIoLS1oYXJib3JsaW5lLXVpLWFjY2VudCk7CiAgbWFyZ2luOjAgNnB4IDJweCAwOwogIGNvbnRlbnQ6IiI7Cn0KLnNjb3JlYm9hcmQtbWF0Y2h1cCB7CiAgZGlzcGxheTogZ3JpZDsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IG1pbm1heCgwLDFmcikgMTdweCBtaW5tYXgoMCwxZnIpOwogIGdhcDogNXB4OwogIGFsaWduLWl0ZW1zOiBzdHJldGNoOwp9Ci5zY29yZWJvYXJkLXZlcnN1cyB7CiAgYWxpZ24tc2VsZjpjZW50ZXI7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgY29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpOwogIGZvbnQtc2l6ZToxMnB4OwogIGZvbnQtd2VpZ2h0OjcwMDsKfQouc2NvcmVib2FyZC1zaWRlIHsKICBwb3NpdGlvbjpyZWxhdGl2ZTsKICBkaXNwbGF5OmdyaWQ7CiAganVzdGlmeS1pdGVtczpjZW50ZXI7CiAgYWxpZ24tY29udGVudDpzdGFydDsKICBnYXA6NXB4OwogIG1pbi13aWR0aDowOwogIHBhZGRpbmc6OXB4IDZweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBiYWNrZ3JvdW5kOnZhcigtLWhhcmJvcmxpbmUtdWktdGludCx2YXIoLS1zZWNvbmRhcnktYmFja2dyb3VuZC1jb2xvcikpOwogIGJvcmRlci1yYWRpdXM6dmFyKC0taGFyYm9ybGluZS11aS1yYWRpdXMtY29udHJvbCwxNHB4KTsKICBvdmVyZmxvdzpoaWRkZW47Cn0KLnNjb3JlYm9hcmQtYWNjZW50IHsKICBwb3NpdGlvbjphYnNvbHV0ZTsKICBpbnNldC1ibG9jazo5cHg7CiAgaW5zZXQtaW5saW5lLXN0YXJ0OjA7CiAgd2lkdGg6M3B4OwogIGhlaWdodDpjYWxjKDEwMCUgLSAxOHB4KTsKICBwb2ludGVyLWV2ZW50czpub25lOwp9Ci5zY29yZWJvYXJkLXRlYW0tbG9nbyB7CiAgZGlzcGxheTpncmlkOwogIHBsYWNlLWl0ZW1zOmNlbnRlcjsKICB3aWR0aDo0NnB4OwogIGhlaWdodDo0MHB4Owp9Ci5zY29yZWJvYXJkLXRlYW0tbG9nbyBpbWcgeyB3aWR0aDoxMDAlO2hlaWdodDoxMDAlO29iamVjdC1maXQ6Y29udGFpbjsgfQouc2NvcmVib2FyZC10ZWFtLWxvZ286aGFzKGltZykgLnNjb3JlYm9hcmQtbG9nby1mYWxsYmFjayB7IGRpc3BsYXk6bm9uZTsgfQouc2NvcmVib2FyZC1sb2dvLWZhbGxiYWNrIHtjb2xvcjp2YXIoLS1oYXJib3JsaW5lLXVpLWFjY2VudCk7Zm9udC13ZWlnaHQ6NzUwO2ZvbnQtc2l6ZToxN3B4fQouc2NvcmVib2FyZC10ZWFtLW5hbWUge2Rpc3BsYXk6Z3JpZDtnYXA6MnB4O21pbi13aWR0aDowO2xpbmUtaGVpZ2h0OjEuMjt9Ci5zY29yZWJvYXJkLXRlYW0tbmFtZSBzdHJvbmcge2ZvbnQtc2l6ZToxM3B4O292ZXJmbG93LXdyYXA6YW55d2hlcmU7fQouc2NvcmVib2FyZC10ZWFtLW5hbWUgc21hbGwge2ZvbnQtc2l6ZToxMHB4O2xldHRlci1zcGFjaW5nOi4wNWVtO2NvbG9yOnZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKTt9Ci5zY29yZWJvYXJkLXNjb3JlIHsKICBmb250LXNpemU6Y2xhbXAoMjNweCw5Y3F3LDMzcHgpOwogIGZvbnQtd2VpZ2h0Ojc1MDsKICBmb250LXZhcmlhbnQtbnVtZXJpYzp0YWJ1bGFyLW51bXM7CiAgbGluZS1oZWlnaHQ6MS4wNTsKfQouc2NvcmVib2FyZC1mb290ZXIsLnNjb3JlYm9hcmQtZW1wdHkgewogIGNvbG9yOnZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKTsKICBmb250LXNpemU6MTFweDsKICBsaW5lLWhlaWdodDoxLjM1OwogIG92ZXJmbG93LXdyYXA6YW55d2hlcmU7CiAgbWFyZ2luOjExcHggMCAwOwp9CkBjb250YWluZXIobWF4LXdpZHRoOjI4NXB4KXsKICAuc2NvcmVib2FyZC1tYXRjaHVwe2dhcDozcHh9CiAgLnNjb3JlYm9hcmQtc2lkZXtwYWRkaW5nLWlubGluZTo1cHh9CiAgLnNjb3JlYm9hcmQtdGVhbS1uYW1lIHN0cm9uZ3tmb250LXNpemU6MTJweH0KICAuc2NvcmVib2FyZC10ZWFtLWxvZ297d2lkdGg6MzhweDtoZWlnaHQ6MzRweH0KfQouc2NvcmVib2FyZC10ZWFtLW5hbWUgeyBtaW4tYmxvY2stc2l6ZTogMzRweDsgYWxpZ24tY29udGVudDogc3RhcnQ7IH0KLnNjb3JlYm9hcmQtbW9kYWwgeyBwYWRkaW5nOiAwOyBvdmVyZmxvdzogdmlzaWJsZTsgfQouc2NvcmVib2FyZC1tb2RhbCAuc2NvcmVib2FyZC1zdGF0dXMgeyBtYXJnaW4tYmxvY2stc3RhcnQ6IDJweDsgfQouc2NvcmVib2FyZC1pbmZvIHsgZGlzcGxheTpncmlkOyBnYXA6N3B4OyBtYXJnaW46MTRweCAwIDE2cHg7IH0KLnNjb3JlYm9hcmQtaW5mbyA+IGRpdiB7IGRpc3BsYXk6Z3JpZDsgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjQ1cHggbWlubWF4KDAsMWZyKTsgZ2FwOjhweDsgfQouc2NvcmVib2FyZC1pbmZvIGR0IHsgY29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpOyBmb250LXNpemU6MTJweDsgfQouc2NvcmVib2FyZC1pbmZvIGRkIHsgbWFyZ2luOjA7IGZvbnQtc2l6ZToxM3B4OyBvdmVyZmxvdy13cmFwOmFueXdoZXJlOyB9CgovKiBCcm9hZGNhc3Qtc3R5bGUgbWF0Y2h1cDoga2VlcCB0eXBlIG9uIHRoZSBuYXZ5IGZvcmVncm91bmQsIGxpZ2h0IHRoZSBzdGFnZSB3aXRoIHRlYW0gYXJ0d29yay4gKi8KLnNjb3JlYm9hcmQtc2lkZSB7IGlzb2xhdGlvbjppc29sYXRlOyBnYXA6NHB4OyBwYWRkaW5nLWJsb2NrOjEwcHg7IH0KLnNjb3JlYm9hcmQtc2lkZSA+IDpub3QoLnNjb3JlYm9hcmQtYXJ0LC5zY29yZWJvYXJkLXdhdGVybWFyaywuc2NvcmVib2FyZC1hY2NlbnQpe3otaW5kZXg6MX0KLnNjb3JlYm9hcmQtYXJ0LC5zY29yZWJvYXJkLXdhdGVybWFyayB7cG9zaXRpb246YWJzb2x1dGU7cG9pbnRlci1ldmVudHM6bm9uZTt6LWluZGV4OjA7fQouc2NvcmVib2FyZC1hcnQge2luc2V0OjA7d2lkdGg6MTAwJTtoZWlnaHQ6MTAwJTt9Ci5zY29yZWJvYXJkLWNvbG9yLWZpZWxkIHtvcGFjaXR5Oi4yNDt9Ci5zY29yZWJvYXJkLWNvbG9yLWJhbmQge29wYWNpdHk6LjE4O30KLnNjb3JlYm9hcmQtY29sb3ItcnVsZSB7b3BhY2l0eTouMzU7ZmlsbDpub25lO3N0cm9rZS13aWR0aDouNjU7dmVjdG9yLWVmZmVjdDpub24tc2NhbGluZy1zdHJva2U7fQovKiBPdmVyc2l6ZWQgZGVjb3JhdGl2ZSBtYXJrcyBhcmUgY2xpcHBlZCBieSB0aGVpciBvd24gdGVhbSBwYW5lbC4gKi8KLnNjb3JlYm9hcmQtd2F0ZXJtYXJrIHsKICBpbmxpbmUtc2l6ZToxNzAlOwogIGJsb2NrLXNpemU6YXV0bzsKICBtYXgtaW5saW5lLXNpemU6bm9uZTsKICBhc3BlY3QtcmF0aW86MTsKICBpbnNldC1pbmxpbmUtZW5kOi00OSU7CiAgaW5zZXQtYmxvY2stc3RhcnQ6NTAlOwogIG9iamVjdC1maXQ6Y29udGFpbjsKICBvcGFjaXR5Oi4xNjsKICB0cmFuc2Zvcm06dHJhbnNsYXRlWSgtNDYlKSByb3RhdGUoLTEzZGVnKTsKfQouc2NvcmVib2FyZC1zaWRlOmZpcnN0LWNoaWxkIC5zY29yZWJvYXJkLXdhdGVybWFyayB7aW5zZXQtaW5saW5lLWVuZDphdXRvO2luc2V0LWlubGluZS1zdGFydDotNDklO30KLnNjb3JlYm9hcmQtYWNjZW50e3otaW5kZXg6MX0KLnNjb3JlYm9hcmQtcm9sZSB7CiAgY29sb3I6IHZhcigtLXByaW1hcnktdGV4dC1jb2xvcik7CiAgb3BhY2l0eTouODM7CiAgZm9udC1zaXplOjlweDsKICBsZXR0ZXItc3BhY2luZzouMTNlbTsKICBsaW5lLWhlaWdodDoxLjI7CiAgZm9udC13ZWlnaHQ6NzUwOwogIHRleHQtdHJhbnNmb3JtOnVwcGVyY2FzZTsKfQouc2NvcmVib2FyZC10ZWFtLWxvZ297d2lkdGg6NjBweDtoZWlnaHQ6NTJweDt9Ci5zY29yZWJvYXJkLXRlYW0tbG9nbyBpbWd7ZmlsdGVyOmRyb3Atc2hhZG93KDAgMXB4IDJweCAjMDAwNSl9Ci5zY29yZWJvYXJkLXRlYW0tbmFtZXttaW4tYmxvY2stc2l6ZTozMnB4O30KLnNjb3JlYm9hcmQtc2NvcmV7Zm9udC1zaXplOmNsYW1wKDMwcHgsMTFjcXcsNDRweCk7bGV0dGVyLXNwYWNpbmc6LS4wMzVlbTtsaW5lLWhlaWdodDoxLjAyO30KLnNjb3JlYm9hcmQtdmVyc3VzID4gc3BhbiB7ZGlzcGxheTpibG9jaztib3JkZXItcmFkaXVzOjk5OXB4O2JhY2tncm91bmQ6dmFyKC0taGFyYm9ybGluZS11aS10aW50LHZhcigtLXNlY29uZGFyeS1iYWNrZ3JvdW5kLWNvbG9yKSk7bGluZS1oZWlnaHQ6MThweDt9Cjpob3N0KDpub3QoW2hhcmJvcmxpbmUtdWktZGFya10pKSAuc2NvcmVib2FyZC1jb2xvci1maWVsZHtvcGFjaXR5Oi4xNn0KOmhvc3QoOm5vdChbaGFyYm9ybGluZS11aS1kYXJrXSkpIC5zY29yZWJvYXJkLWNvbG9yLWJhbmR7b3BhY2l0eTouMTR9Cjpob3N0KDpub3QoW2hhcmJvcmxpbmUtdWktZGFya10pKSAuc2NvcmVib2FyZC13YXRlcm1hcmt7b3BhY2l0eTouMTJ9CkBjb250YWluZXIobWF4LXdpZHRoOjI4NXB4KXsKICAuc2NvcmVib2FyZC10ZWFtLWxvZ297d2lkdGg6NDlweDtoZWlnaHQ6NDNweH0KfQoKLnNjb3JlYm9hcmQtd2F0Y2gtbGluayB7CiAgY29sb3I6dmFyKC0taGFyYm9ybGluZS11aS1hY2NlbnQsdmFyKC0tcHJpbWFyeS10ZXh0LWNvbG9yKSk7CiAgZm9udC13ZWlnaHQ6NjUwOwogIHRleHQtZGVjb3JhdGlvbjp1bmRlcmxpbmU7CiAgdGV4dC11bmRlcmxpbmUtb2Zmc2V0Oi4xNWVtOwp9Ci5zY29yZWJvYXJkLXdhdGNoLWxpbms6aG92ZXIge3RleHQtZGVjb3JhdGlvbi10aGlja25lc3M6MnB4O30KLnNjb3JlYm9hcmQtd2F0Y2gtbGluazpmb2N1cy12aXNpYmxlIHtvdXRsaW5lOjJweCBzb2xpZCBjdXJyZW50Q29sb3I7b3V0bGluZS1vZmZzZXQ6M3B4O2JvcmRlci1yYWRpdXM6MnB4O30KCi5zY29yZWJvYXJkLXNob3RzIHttYXJnaW4tYmxvY2s6MTFweCAwO30KLnNjb3JlYm9hcmQtc2hvdHMtbGFiZWwge2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyIGF1dG8gMWZyO2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6NnB4O21hcmdpbi1ibG9jay1lbmQ6NXB4O2NvbG9yOnZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKTtmb250LXNpemU6MTBweDt9Ci5zY29yZWJvYXJkLXNob3RzLWxhYmVsIHN0cm9uZyB7Zm9udC1zaXplOjEycHg7Y29sb3I6dmFyKC0tcHJpbWFyeS10ZXh0LWNvbG9yKTtmb250LXZhcmlhbnQtbnVtZXJpYzp0YWJ1bGFyLW51bXM7fQouc2NvcmVib2FyZC1zaG90cy1sYWJlbCBzdHJvbmc6bGFzdC1jaGlsZCB7anVzdGlmeS1zZWxmOmVuZDt9Ci5zY29yZWJvYXJkLXNob3RzIHN2ZyB7ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO2hlaWdodDo1cHg7Ym9yZGVyLXJhZGl1czo5OTlweDtvdmVyZmxvdzpoaWRkZW47YmFja2dyb3VuZDp2YXIoLS1oYXJib3JsaW5lLXVpLXRpbnQsdmFyKC0tZGl2aWRlci1jb2xvcikpO2NvbG9yOnZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50KTt9Ci5zY29yZWJvYXJkLXNob3RzIHN2ZyByZWN0ICsgcmVjdCB7b3BhY2l0eTouNzY7fQouc2NvcmVib2FyZC1jbG9jay1zdGF0ZSB7ZGlzcGxheTppbmxpbmUtZmxleDthbGlnbi1pdGVtczpjZW50ZXI7Z2FwOjRweDttYXJnaW4taW5saW5lLXN0YXJ0OjdweDtwYWRkaW5nOjFweCA1cHg7Ym9yZGVyLXJhZGl1czo5OTlweDtiYWNrZ3JvdW5kOnZhcigtLWhhcmJvcmxpbmUtdWktdGludCx2YXIoLS1zZWNvbmRhcnktYmFja2dyb3VuZC1jb2xvcikpO2NvbG9yOnZhcigtLXNlY29uZGFyeS10ZXh0LWNvbG9yKTtmb250LXNpemU6MTBweDt9Ci5zY29yZWJvYXJkLWNsb2NrLXN0YXRlID4gc3BhbiB7d2lkdGg6NXB4O2hlaWdodDo1cHg7Ym9yZGVyLXJhZGl1czoxcHg7YmFja2dyb3VuZDpjdXJyZW50Q29sb3I7fQouc2NvcmVib2FyZC1jbG9jay1ydW5uaW5nID4gc3BhbiB7Ym9yZGVyLXJhZGl1czo1MCU7Y29sb3I6dmFyKC0taGFyYm9ybGluZS11aS1hY2NlbnQpO2FuaW1hdGlvbjpoYXJib3JsaW5lLXVpLWNsb2NrLXB1bHNlIDEuNXMgZWFzZS1vdXQgaW5maW5pdGU7fQpAa2V5ZnJhbWVzIGhhcmJvcmxpbmUtdWktY2xvY2stcHVsc2UgezAlLDEwMCUge29wYWNpdHk6LjY1O3RyYW5zZm9ybTpzY2FsZSguOSl9IDQ1JSB7b3BhY2l0eToxO3RyYW5zZm9ybTpzY2FsZSgxLjMpfX0KQG1lZGlhIChwcmVmZXJzLXJlZHVjZWQtbW90aW9uOnJlZHVjZSl7LnNjb3JlYm9hcmQtY2xvY2stcnVubmluZyA+IHNwYW4ge2FuaW1hdGlvbjpub25lfX0KLnNjb3JlYm9hcmQtbGF0ZXN0IHttYXJnaW4tYmxvY2s6MTNweCAwO3BhZGRpbmctYmxvY2stc3RhcnQ6MTBweDtib3JkZXItdG9wOjFweCBzb2xpZCB2YXIoLS1kaXZpZGVyLWNvbG9yKTt9Ci5zY29yZWJvYXJkLWxhdGVzdCBoMyB7bWFyZ2luOjAgMCA0cHg7Y29sb3I6dmFyKC0tc2Vjb25kYXJ5LXRleHQtY29sb3IpO2ZvbnQtc2l6ZToxMXB4O2ZvbnQtd2VpZ2h0OjY1MDt9Ci5zY29yZWJvYXJkLWxhdGVzdCBwIHttYXJnaW46MDtjb2xvcjp2YXIoLS1wcmltYXJ5LXRleHQtY29sb3IpO2ZvbnQtc2l6ZToxM3B4O2xpbmUtaGVpZ2h0OjEuNDtvdmVyZmxvdy13cmFwOmFueXdoZXJlO30K';
  static cardSurface=true;
  static rows=3;
  static modalFor(owner,g){
    if(g.teams?.length!==2)return null;
    const attributes=owner.entity(owner.cfg.entity)?.attributes??{};
    const gameURL=espnGameURL(attributes.event_url);
    const last=g.label==='Live'&&typeof attributes.last_play==='string'?attributes.last_play.trim():'';
    const latest=last&&!/^(?:[-—]|n\/a|none|null|unknown|unavailable)$/i.test(last)?'<section class="scoreboard-latest"><h3>Latest play</h3><p>'+html(last.slice(0,350))+'</p></section>':'';
    const rows=[['Start',html(g.label==='Upcoming'?'':g.when)],['Venue',html(g.venue)],['Watch',watchLinks(g)],['Game',gameURL?watchLink('Game page on ESPN',gameURL,'scores and game details'):'']];
    const info=rows.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+html(k)+'</dt><dd>'+v+'</dd></div>').join('');
    return {title:'Game details',focusHeading:true,
      body:'<section class="scoreboard scoreboard-modal" aria-label="Matchup">'+board(owner,g,{modal:true})+latest+
        (info?'<dl class="scoreboard-info">'+info+'</dl>':'')+'</section>'};
  }
  render(){
    const g=this.game(),title=this.cfg.title||'Team Tracker';
    const active=g.teams?.length===2;
    const clickable=active&&this.cfg.show_details!==false;
    const hdr=this.cardHeader({title,kind:'eyebrow',action:clickable?'team-tracker':null,actionLabel:'Open game details',wholeCard:clickable});
    if(!active){liveStatus(this,g,{});return '<section class="card scoreboard">'+hdr+'<p class="scoreboard-empty">'+html([g.matchup,g.subtitle].filter(Boolean).join(' · '))+'</p></section>';}
    const tv=channels(g),footer=[g.venue,tv.length===1?tv[0]:tv.length?tv[0]+' + '+(tv.length-1)+' more':''].filter(Boolean).map(html).join(' · ');
    return '<section class="card scoreboard'+(clickable?' card-surface':'')+'" aria-label="'+html(title)+'">'+hdr+board(this,g)+
      (footer?'<div class="scoreboard-footer">'+footer+'</div>':'')+'</section>';
  }
}
const tag='harborline-ui-home-team-scoreboard';
if(!customElements.get(tag))customElements.define(tag,NavyTeamScoreboard);
window.customCards??=[];
if(!window.customCards.some(c=>c.type===tag))window.customCards.push({type:tag,name:'Navy Home · Team Tracker scoreboard',description:'Desktop game score, schedule, and team accents.',preview:false});
