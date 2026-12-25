// Perspective without a second page-scrolling engine. Only a small band of
// cards near the viewport is transformed; the browser handles touch momentum.
export const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
// Spotlight cover-flow: continuous position-based focus, no velocity skew.
// The center poster is full size and bright, neighboring posters recede in
// size, vertical position, angle and light along a single smooth curve.
export function curvePose(distance,width,pitch=Math.max(1,width*.255)){
 const t=distance/Math.max(1,pitch),a=1-Math.exp(-Math.pow(t/1.28,2)),limited=Math.tanh(t*.72);
 const scale=1-.36*a;
 return {angle:-18*limited,scaleX:scale,scaleY:scale,y:43*a,roll:3.2*limited,
   shift:-distance*.19*a,opacity:1-.52*a};
}
// Frame-rate independent smoothing of measured drag velocity.
export function motionResponse(previous,delta,dt){
 const elapsed=clamp(dt,1,80),raw=clamp(delta/elapsed,-4.2,4.2);
 const tau=Math.abs(raw)>Math.abs(previous)?46:82;
 const value=raw+(previous-raw)*Math.exp(-elapsed/tau);
 return Math.abs(value)<.012?0:value;
}
export function inertiaStep(v,dt,tau=195){
 const t=clamp(dt,0,40),d=Math.exp(-t/tau);
 return {velocity:v*d,dx:v*tau*(1-d)};
}
export function nearestIndex(centers,pos){
 if(!centers.length)return -1;
 let lo=0,hi=centers.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(centers[mid]<pos)lo=mid+1;else hi=mid}
 return lo>0&&Math.abs(centers[lo-1]-pos)<=Math.abs(centers[lo]-pos)?lo-1:lo;
}
// Exact exponential integration produces the same glide at 60 or 120 Hz.
export function keyMotion(velocity,target,dt,tau=100){
 const t=clamp(dt,0,48),f=Math.exp(-t/tau);
 return {velocity:target+(velocity-target)*f,dx:target*t+(velocity-target)*tau*(1-f)};
}
export const loopIndex=(index,count)=>count>0?((index%count)+count)%count:-1;
// Keep several cards ahead of a native touch fling. A slightly larger retain
// band avoids repeatedly tearing down and restoring content at its boundaries.
export function virtualCardBand(index,count,visibleRadius){
 const span=Math.max(0,Math.ceil(visibleRadius)),lo=Math.max(0,index-span-4),hi=Math.min(count,index+span+5);
 return {start:lo,end:hi,retainStart:Math.max(0,index-span-8),retainEnd:Math.min(count,index+span+9)};
}

// Recenter by a whole cycle, preserving the exact fractional card position.
// A generous runway on both sides means native scrolling need not recenter
// anywhere near the visible seam between the last title and the first.
export function loopPosition(value,first,period,runway){
 if(!(period>0)||value>=first-runway&&value<first+period+runway)return value;
 return first+((value-first)%period+period)%period;
}
export function mountCarousel(doc=document,win=window){
 const grid=doc.getElementById('cards'),controls=doc.getElementById('carousel-controls'),prev=doc.getElementById('carousel-prev'),next=doc.getElementById('carousel-next'),position=doc.getElementById('carousel-position');
 if(!grid||!controls||!prev||!next||!position)return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let cards=[],originals=[],centers=[],width=0,frame=0,inertia=0,active=false,drag=null,focused=-1,painted=new Map(),ignoreClickUntil=0,maxScroll=0,navTarget=null,dragGoal=null;
 let buffer=0,period=0,first=0,runway=0,glideX=null,rememberedId=null;
 const held=new Set();let keyFrame=0,keyX=null,keyV=0,keyTime=null;
 const isOn=()=>grid.classList.contains('carousel-view');
 const railShifting=()=>doc.body.classList.contains('rail-shifting');
 const bound=x=>clamp(x,0,maxScroll);
 function stopKeys(){held.clear();if(keyFrame)win.cancelAnimationFrame(keyFrame);keyFrame=0;keyX=null;keyV=0;keyTime=null}
 function stop(){if(inertia)win.cancelAnimationFrame(inertia);inertia=0;navTarget=null;glideX=null;stopKeys()}
 function clearCard(card){card.style.removeProperty('--carousel-transform');card.style.removeProperty('--carousel-opacity');card.style.removeProperty('--carousel-shade');card.style.removeProperty('z-index')}
 function resetPaint(){for(const card of painted.keys())clearCard(card);painted.clear()}
 function removeCopies(){for(const c of grid.querySelectorAll('[data-loop-copy]'))c.remove()}
 function copyCard(card){
   const copy=card.cloneNode(true);copy.dataset.loopCopy='true';copy.setAttribute('aria-hidden','true');copy.classList.remove('card-lit');clearCard(copy);
   if(copy.dataset.cardId){copy.innerHTML='';delete copy.dataset.hydrated;copy.dataset.action='details';copy.dataset.id=copy.dataset.cardId;return copy}
   for(const el of copy.querySelectorAll('button,a,input,select,[tabindex]'))el.tabIndex=-1;
   const poster=copy.querySelector('.poster'),img=poster?.querySelector('img');
   poster?.classList.remove('poster-loading');if(img){img.alt='';img.loading='lazy';img.decoding='async';img.onerror=()=>{const fallback=img.dataset.fallback;if(fallback&&img.src!==fallback){delete img.dataset.fallback;img.src=fallback}else img.remove()};img.draggable=false}
   return copy;
 }
 function makeCopies(count){
   removeCopies();if(!count)return;
   const head=doc.createDocumentFragment(),tail=doc.createDocumentFragment(),n=originals.length;
   for(let j=-count;j<0;j++)head.append(copyCard(originals[loopIndex(j,n)]));
   for(let j=0;j<count;j++)tail.append(copyCard(originals[loopIndex(j,n)]));
   grid.prepend(head);grid.append(tail);
 }
 function recenter(left){
   const target=loopPosition(left,first,period,runway),delta=target-left;if(Math.abs(delta)<.5)return left;
   // Identical repeated neighbors make this coordinate rebase visually
   // invisible. Shift the drag/inertia origin by the same amount.
   if(drag)drag.left+=delta;if(glideX!==null)glideX+=delta;if(keyX!==null)keyX+=delta;
   if(dragGoal!==null)dragGoal+=delta;
   if(navTarget!==null){const step=period/Math.max(1,originals.length);navTarget=clamp(navTarget+Math.round(delta/step),0,centers.length-1)}
   grid.scrollLeft=bound(target);
   if(navTarget!==null){const destination=bound(centers[navTarget]-width/2);if(Math.abs(destination-grid.scrollLeft)>2)grid.scrollTo({left:destination,behavior:'smooth'});else navTarget=null}
   return grid.scrollLeft;
 }
 function request(){if(isOn()&&!frame&&!railShifting())frame=win.requestAnimationFrame(paint)}
 function paint(now){
   frame=0;if(!isOn()||!cards.length||railShifting())return;
   // Coalesce pointer events to one compositor scroll write per display frame.
   if(dragGoal!==null){grid.scrollLeft=bound(dragGoal);dragGoal=null}
   const left=recenter(grid.scrollLeft),x=left+width/2,i=nearestIndex(centers,x);
   const step=centers.length>1?Math.max(1,centers[1]-centers[0]):width;
   const range=Math.ceil(width/step/2)+2,visible=new Map();
   if(focused!==i&&grid.classList.contains('carousel-virtual')){
     const band=virtualCardBand(i,cards.length,range);
     doc.dispatchEvent(new win.CustomEvent('vault:carousel-band',{detail:{visible:cards.slice(band.start,band.end),retain:new Set(cards.slice(band.retainStart,band.retainEnd))}}));
   }

   if(!reduced.matches)for(let j=Math.max(0,i-range);j<=Math.min(cards.length-1,i+range);j++){
     const card=cards[j],p=curvePose(centers[j]-x,width,step);
     // Quantized paint values avoid redundant style writes once motion settles.
     const transform=`perspective(980px) translate3d(${p.shift.toFixed(1)}px,${p.y.toFixed(1)}px,0) rotateY(${p.angle.toFixed(1)}deg) rotateZ(${p.roll.toFixed(1)}deg) scale(${p.scaleX.toFixed(3)},${p.scaleY.toFixed(3)})`;
     const z=String(100-Math.min(99,Math.round(Math.abs(centers[j]-x)/8))),opacity=p.opacity.toFixed(3),old=painted.get(card);
     if(old?.transform!==transform)card.style.setProperty('--carousel-transform',transform);
     if(old?.z!==z)card.style.zIndex=z;
     if(old?.opacity!==opacity){card.style.setProperty('--carousel-opacity',opacity);card.style.setProperty('--carousel-shade',(1-p.opacity).toFixed(3))}
     visible.set(card,{transform,z,opacity});
   }
   for(const card of painted.keys())if(!visible.has(card))clearCard(card);
   painted=visible;
   if(focused!==i){focused=i;const logical=loopIndex(i-buffer,originals.length);position.textContent=(logical+1)+' / '+originals.length;rememberedId=originals[logical]?.dataset?.cardId||originals[logical]?.querySelector('.poster')?.dataset?.id||null}
   if(navTarget!==null&&Math.abs(left-bound(centers[navTarget]-width/2))<2)navTarget=null;
   const start=originals.length<2,end=start;
   if(prev.disabled!==start)prev.disabled=start;if(next.disabled!==end)next.disabled=end;
 }
 function go(i,smooth=true){
   if(!isOn()||!cards.length)return;
   i=clamp(i,0,cards.length-1);stop();
   const target=bound(centers[i]-width/2),animated=smooth&&!reduced.matches;
   if(animated)navTarget=i;
   grid.scrollTo({left:target,behavior:animated?'smooth':'instant'});request();
 }
 function stepCard(dir){go((navTarget??nearestIndex(centers,grid.scrollLeft+width/2))+dir)}
 function refresh(){
   const on=isOn(),real=[...grid.querySelectorAll('.anime-card:not([data-loop-copy])')],old=rememberedId;
   if(!on){if(active){stop();drag=null;detachPointerMove();dragGoal=null;grid.classList.remove('carousel-dragging');resetPaint();removeCopies();grid.style.removeProperty('--carousel-card-width');active=false;originals=[];cards=[];centers=[];buffer=0;period=0}return}
   const changed=real.length!==originals.length||real.some((c,i)=>originals[i]!==c),entering=!active,oldWidth=width;
   width=grid.clientWidth;if(!width)return;
   active=true;controls.hidden=false;originals=real;
   const cardWidth=Math.min(290,Math.max(160,Math.round(width*.72)));
   const needed=real.length>1?Math.max(10,Math.ceil(width/cardWidth)*2+4):0;
   const copies=grid.querySelectorAll('[data-loop-copy]').length,rebuild=entering||changed||needed!==buffer||copies!==needed*2;
   if(!rebuild&&Math.abs(width-oldWidth)<1){request();return}
   stop();if(drag){drag=null;detachPointerMove();dragGoal=null;grid.classList.remove('carousel-dragging')}
   resetPaint();grid.style.setProperty('--carousel-card-width',cardWidth+'px');
   if(rebuild){buffer=needed;makeCopies(buffer)}
   cards=[...grid.querySelectorAll('.anime-card')];
   if(cards.length>80){const start=cards[0].offsetLeft+cards[0].offsetWidth/2,last=cards.at(-1),end=last.offsetLeft+last.offsetWidth/2;const pitch=(end-start)/(cards.length-1);centers=cards.map((_,i)=>start+i*pitch)}
   else centers=cards.map(c=>c.offsetLeft+c.offsetWidth/2);maxScroll=Math.max(0,grid.scrollWidth-width);
   if(!cards.length){focused=-1;period=0;position.textContent='0 / 0';prev.disabled=next.disabled=true;return}
   first=centers[buffer]-width/2;period=buffer?centers[buffer+real.length]-centers[buffer]:0;
   runway=period?Math.max(0,Math.min(first,maxScroll-first-period)*.64):0;
   const keep=old?real.findIndex(c=>(c.dataset?.cardId||c.querySelector('.poster')?.dataset?.id)===old):-1;
   focused=-1;go(buffer+Math.max(0,keep),false);request();
 }
 function detachPointerMove(){win.removeEventListener('pointermove',pointerMove)}
 function pointerDown(e){
   if(!isOn()||e.pointerType!=='mouse'||e.button!==0||e.target.closest('.card-actions, input,textarea,select, .empty'))return;
   if(e.target.closest('[data-loop-copy]'))e.preventDefault();
   if(navTarget!==null)grid.scrollTo({left:grid.scrollLeft,behavior:'instant'});stop();dragGoal=null;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:grid.scrollLeft,lastX:e.clientX,lastT:win.performance.now(),v:0,moved:false};win.addEventListener('pointermove',pointerMove,{passive:false});
 }
 function pointerMove(e){
   if(!drag||e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved){if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(dy))return;drag.moved=true;grid.setPointerCapture?.(e.pointerId);grid.classList.add('carousel-dragging')}
   e.preventDefault();const now=win.performance.now(),dt=Math.max(8,now-drag.lastT);
   drag.v=motionResponse(drag.v,drag.lastX-e.clientX,dt);
   drag.lastT=now;drag.lastX=e.clientX;dragGoal=bound(drag.left-dx);request();
 }
 function release(e){
   if(!drag||e.pointerId!==drag.id)return;
   const d=drag;drag=null;detachPointerMove();if(dragGoal!==null){grid.scrollLeft=bound(dragGoal);dragGoal=null;request()}grid.classList.remove('carousel-dragging');
   if(!d.moved)return;
   ignoreClickUntil=win.performance.now()+280;if(grid.hasPointerCapture?.(e.pointerId))grid.releasePointerCapture(e.pointerId);
   if(reduced.matches||e.type==='pointercancel')return;
   let v=win.performance.now()-d.lastT>90?0:d.v,last=win.performance.now();glideX=grid.scrollLeft;
   function glide(now){
     inertia=0;const step=inertiaStep(v,now-last);last=now;v=step.velocity;
     const target=bound(glideX+step.dx);glideX=target;grid.scrollLeft=target;const rebased=recenter(target);request();
     if(Math.abs(v)<.035||!period&&(target<=0||target>=maxScroll)){go(nearestIndex(centers,rebased+width/2));return;}
     inertia=win.requestAnimationFrame(glide)
   }
   if(Math.abs(v)>.035)inertia=win.requestAnimationFrame(glide);else go(nearestIndex(centers,grid.scrollLeft+width/2));
 }
 // Horizontal keys work whenever this layout is visible, even if the
 // user just clicked a layout/category button. Up/down stay native.
 function keysAvailable(e){
   if(e.defaultPrevented||e.target?.closest?.('#tabs')||!isOn()||originals.length<2||drag||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||
      e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])')||
      (doc.body.classList.contains('gallery-active')||doc.body.classList.contains('admin-active'))||doc.querySelector('#modal:not([hidden])'))return false;
   const r=grid.getBoundingClientRect();
   return Math.min(r.bottom,win.innerHeight)-Math.max(r.top,0)>40;
 }
 function keyboardTick(now){
   keyFrame=0;if(!isOn()||doc.hidden||(doc.body.classList.contains('gallery-active')||doc.body.classList.contains('admin-active'))||doc.querySelector('#modal:not([hidden])')){stopKeys();return}
   const direction=Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'));
   const dt=keyTime===null?16.67:Math.max(1,now-keyTime);keyTime=now;
   const step=keyMotion(keyV,direction*1.28,dt,direction?94:170);keyV=step.velocity;
   keyX=bound((keyX??grid.scrollLeft)+step.dx);grid.scrollLeft=keyX;recenter(keyX);request();
   if(held.size||Math.abs(keyV)>.028)keyFrame=win.requestAnimationFrame(keyboardTick);
   else {keyX=null;keyV=0;keyTime=null}
 }
 function keyDown(e){
   if(!['ArrowLeft','ArrowRight'].includes(e.key)||!keysAvailable(e))return;
   e.preventDefault();if(held.has(e.key))return;
   if(reduced.matches){if(!e.repeat)stepCard(e.key==='ArrowRight'?1:-1);return}
   if(!held.size&&!keyFrame){if(navTarget!==null)grid.scrollTo({left:grid.scrollLeft,behavior:'instant'});stop();keyX=grid.scrollLeft;keyTime=null;keyV=e.key==='ArrowRight'?.46:-.46}
   held.add(e.key);if(!keyFrame)keyFrame=win.requestAnimationFrame(keyboardTick);
 }
 function keyUp(e){if(held.delete(e.key))e.preventDefault()}
 win.addEventListener('keydown',keyDown);win.addEventListener('keyup',keyUp);
 win.addEventListener('blur',stopKeys);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stopKeys()});
 grid.addEventListener('scroll',request,{passive:true});
 grid.addEventListener('pointerdown',pointerDown);
 win.addEventListener('pointerup',release);win.addEventListener('pointercancel',release);
 grid.addEventListener('wheel',stop,{passive:true});
 grid.addEventListener('dragstart',e=>{if(isOn())e.preventDefault()});
 grid.addEventListener('click',e=>{if(isOn()&&win.performance.now()<ignoreClickUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
 grid.addEventListener('keydown',e=>{if(!isOn()||e.target!==grid)return;if(e.key==='Home'||e.key==='End'){e.preventDefault();go(e.key==='Home'?buffer:buffer+originals.length-1)}});
 prev.addEventListener('click',()=>stepCard(-1));
 next.addEventListener('click',()=>stepCard(1));
 new win.MutationObserver(refresh).observe(grid,{attributes:true,attributeFilter:['class'],childList:true});
 // A width transition used to rebuild the 707-item carousel on every frame.
 // Retain the selected card and painted poses until the real rail settles.
 doc.addEventListener('vault:rail-start',()=>{
   if(navTarget!==null)grid.scrollTo({left:grid.scrollLeft,behavior:'instant'});
   stop();if(frame)win.cancelAnimationFrame(frame);frame=0;
   if(isOn()&&grid.clientWidth)grid.style.setProperty('--rail-carousel-width',grid.clientWidth+'px');
 });
 doc.addEventListener('vault:rail-settled',()=>{grid.style.removeProperty('--rail-carousel-width');refresh();request()});
 new win.ResizeObserver(()=>{if(!railShifting())refresh()}).observe(grid);reduced.addEventListener?.('change',()=>{stop();resetPaint();request()});
 refresh();
}
if(typeof document!=='undefined')mountCarousel();
