// Lightweight viewport-entry stagger inspired by UI Layouts Timeline Animation.
// Native Web Animations + one observer; the existing card layout is never moved.
export const overviewRevealTiming=Object.freeze({duration:220,stagger:50,rise:6});
export function mountOverviewReveal(doc=document,win=window){
 const stats=doc.getElementById('stats');if(!stats)return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let observer=null,dataObserver=null,visible=false,played=false,animations=[];
 const stopWatching=()=>{observer?.disconnect();dataObserver?.disconnect();doc.removeEventListener('vault:revealed',maybeStart)};
 function skip(){played=true;stopWatching();for(const animation of animations)animation?.cancel?.();animations=[]}
 function maybeStart(){
  if(played||!visible)return;
  if(reduced.matches){skip();return}
  // Reveal the real loaded values, never the disabled loading placeholders.
  if(stats.hasAttribute('aria-busy'))return;
  const loader=doc.getElementById('vault-loader');
  if(doc.documentElement.dataset.vaultLoading==='true'||(loader&&!loader.hidden&&doc.documentElement.dataset.vaultRevealed!=='true'))return;
  const cards=[...stats.querySelectorAll('.stat:not([disabled])')];
  if(cards.length!==5)return;
  played=true;stopWatching();
  // Independent translate preserves each card's existing pointer hover transform.
  // Backwards fill affects only the brief delay, not the settled appearance.
  animations=cards.map((card,index)=>card.animate?.(
   [{opacity:.24,translate:'0 '+overviewRevealTiming.rise+'px'},{opacity:1,translate:'0 0px'}],
   {duration:overviewRevealTiming.duration,delay:index*overviewRevealTiming.stagger,
    easing:'cubic-bezier(.2,.65,.3,1)',fill:'backwards'}
  ));
 }
 if(reduced.matches||typeof win.IntersectionObserver!=='function')return;
 observer=new win.IntersectionObserver(entries=>{const entry=entries.at(-1);visible=!!entry?.isIntersecting;maybeStart()},{threshold:.24});
 observer.observe(stats);
 dataObserver=new win.MutationObserver(maybeStart);dataObserver.observe(stats,{attributes:true,attributeFilter:['aria-busy'],childList:true});
 doc.addEventListener('vault:revealed',maybeStart);
 reduced.addEventListener?.('change',()=>{if(reduced.matches)skip()});
}
if(typeof document!=='undefined')mountOverviewReveal();
