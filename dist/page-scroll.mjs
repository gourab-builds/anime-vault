// Smooth wheel scrolling without transforming the page or replacing touch/keyboard
// scroll. Nested scroll containers, modal/gallery input and pinch-zoom stay native.
export function wheelPixels(delta,mode,height){return delta*(mode===1?17:mode===2?height:1)}
export const clampScroll=(n,max)=>Math.max(0,Math.min(n,Math.max(0,max)));
export function easeScroll(position,target,dt,tau=106){
 const distance=target-position;if(Math.abs(distance)<.65)return target;
 return position+distance*(1-Math.exp(-Math.min(48,Math.max(0,dt))/tau));
}
// Keep OS and browser momentum native (especially precision trackpads). A
// passive scroll lifecycle lets expensive decorative effects yield until idle.
export function mountScrollActivity(doc=document,win=window,settleMs=135){
 const root=doc.documentElement;let timer=0,busy=false;
 function finish(){if(!busy)return;busy=false;timer=0;delete root.dataset.scrolling;doc.dispatchEvent(new win.CustomEvent('vault:scroll-end'))}
 function mark(){if(!busy){busy=true;root.dataset.scrolling='true';doc.dispatchEvent(new win.CustomEvent('vault:scroll-start'))}win.clearTimeout(timer);timer=win.setTimeout(finish,settleMs)}
 win.addEventListener('scroll',mark,{passive:true});
 return ()=>{win.removeEventListener('scroll',mark);win.clearTimeout(timer);finish()};
}
if(typeof document!=='undefined')mountScrollActivity();
