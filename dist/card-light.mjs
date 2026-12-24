// Cursor-directed, screen-space cast shadows. The actual cards and their hover
// image transforms remain independent, while one non-interactive canvas behind
// the collection receives the local shadows and the circular light mask.
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
export function lightGeometry(rect,x,y,radius){
 const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
 const dx=cx-x,dy=cy-y,d=Math.hypot(dx,dy);
 const edge=Math.hypot(Math.max(0,Math.abs(dx)-rect.width/2),Math.max(0,Math.abs(dy)-rect.height/2));
 const influence=radius>0?1-smooth(edge/radius):0;
 const length=Math.min(58,d*.18),inv=d>1e-5?1/d:0;
 return {influence,dx:dx*inv*length,dy:dy*inv*length,
   alpha:influence*(.48+.46*clamp(d/210)),blur:19+12*clamp(d/280),
   ambient:.26*(1-influence*.83),contact:.40*(1-influence*.78),cast:influence*(.24+.36*clamp(d/230))};
}
function round(ctx,x,y,w,h,r){
 const radius=Math.min(r,w/2,h/2);ctx.beginPath();
 if(ctx.roundRect){ctx.roundRect(x,y,w,h,radius);return}
 ctx.moveTo(x+radius,y);ctx.lineTo(x+w-radius,y);ctx.quadraticCurveTo(x+w,y,x+w,y+radius);
 ctx.lineTo(x+w,y+h-radius);ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);
 ctx.lineTo(x+radius,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-radius);
 ctx.lineTo(x,y+radius);ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath();
}
export function mountCardLight(doc=document,win=window){
 const grid=doc.getElementById('cards'),canvas=doc.getElementById('card-light-shadow');
 if(!grid||!canvas)return;
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return;
 const fine=win.matchMedia('(hover: hover) and (pointer: fine)'),reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,w=0,h=0,dpr=1,point=null,near=new Set(),cards=[],observer=null,inView=new Set(),io=null;
 const shadowCache=new Map();const scrolling=()=>doc.documentElement.dataset.scrolling==='true';
 const enabled=()=>!grid.classList.contains('carousel-view')&&fine.matches&&!reduced.matches&&!doc.hidden&&!(doc.body.classList.contains('gallery-active')||doc.body.classList.contains('admin-active'))&&!doc.body.classList.contains('rail-shifting')&&!doc.querySelector('#modal:not([hidden])');
 function restore(card){
   card.classList.remove('card-lit');
   for(const k of ['--card-ambient','--card-contact','--card-shadow-x','--card-shadow-y','--card-cast'])card.style.removeProperty(k);
 }
 function clear(){
   if(!point&&!near.size&&!frame)return;
   if(frame)win.cancelAnimationFrame(frame);frame=0;point=null;
   for(const card of near)restore(card);near.clear();
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);canvas.classList.remove('active')
 }
 function resize(){
   if(grid.classList.contains('carousel-view')){canvas.width=canvas.height=1;return}
   if(!fine.matches){canvas.width=canvas.height=1;return}
   w=win.innerWidth;h=win.innerHeight;dpr=Math.min(1,Math.sqrt(1050000/Math.max(1,w*h)));
   canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));if(point)request()
 }
 function refresh(){
   if(grid.classList.contains('carousel-view')||!fine.matches){clear();cards=[];io?.disconnect();inView.clear();if(canvas.width!==1)canvas.width=canvas.height=1;return}
   if(canvas.width<=1)resize();
   for(const c of near)if(!c.isConnected){near.delete(c)}
   cards=[...grid.querySelectorAll('.anime-card')];if(io){io.disconnect();inView.clear();for(const card of cards)io.observe(card)}if(point)request();
 }
 // The cast shape is blurred only when its size changes, never once per
 // card on every pointer frame. Reuse small soft textures at screen resolution.
 function softSprite(rect,blur){
   const sw=Math.max(8,Math.round(rect.width/8)*8),sh=Math.max(8,Math.round(rect.height/8)*8),b=Math.round(blur/4)*4,pad=b*3,key=[sw,sh,b].join(':');
   if(shadowCache.has(key))return shadowCache.get(key);
   const sprite=doc.createElement('canvas');sprite.width=sw+pad*2;sprite.height=sh+pad*2;
   const sc=sprite.getContext('2d');if(!sc)return null;
   sc.fillStyle='#000514';if('filter' in sc){sc.filter='blur('+b+'px)';round(sc,pad,pad,sw,sh,18);sc.fill();sc.filter='none'}
   else{sc.shadowColor='#000514';sc.shadowBlur=b*2;sc.shadowOffsetX=sprite.width+pad;round(sc,pad-sc.shadowOffsetX,pad,sw,sh,18);sc.fill()}
   const entry={sprite,pad,sw,sh};shadowCache.set(key,entry);if(shadowCache.size>24)shadowCache.delete(shadowCache.keys().next().value);return entry;
 }
 function request(){if(!frame&&!scrolling())frame=win.requestAnimationFrame(draw)}
 function draw(){
   frame=0;if(scrolling())return;if(!point||!enabled()){clear();return}
   const {x,y}=point,radius=Math.min(430,Math.max(275,w*.29));
   // Read geometry first, then update styles. Only viewport-near cards render.
   const visible=[];
   for(const card of (io?inView:cards)){
     const rect=card.getBoundingClientRect();if(rect.bottom<-55||rect.top>h+55||rect.right<-55||rect.left>w+55)continue;
     visible.push({card,rect,light:lightGeometry(rect,x,y,radius)});
   }
   const affected=visible.filter(t=>t.light.influence>.008),next=new Set(affected.map(t=>t.card));
   for(const c of near)if(!next.has(c))restore(c);near=next;
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
   if(!affected.length){canvas.classList.remove('active');return}
   canvas.classList.add('active');
   ctx.globalCompositeOperation='source-over';
   for(const {card,rect:r,light:l} of affected){
     card.classList.add('card-lit');
     card.style.setProperty('--card-ambient',l.ambient.toFixed(3));card.style.setProperty('--card-contact',l.contact.toFixed(3));card.style.setProperty('--card-shadow-x',l.dx.toFixed(1)+'px');card.style.setProperty('--card-shadow-y',l.dy.toFixed(1)+'px');card.style.setProperty('--card-cast',l.cast.toFixed(3));
     const cached=softSprite(r,l.blur);if(cached){ctx.globalAlpha=l.alpha;ctx.drawImage(cached.sprite,r.left+l.dx-cached.pad,r.top+l.dy-cached.pad,r.width+2*cached.pad,r.height+2*cached.pad);ctx.globalAlpha=1}
   }
   // Keep every card face clean even where one card casts toward another.
   ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';
   for(const {rect:r} of visible){round(ctx,r.left,r.top,r.width,r.height,18);ctx.fill()}
   // Local torch removes the cast shadows beneath it, with soft feathered edges.
   const light=ctx.createRadialGradient(x,y,0,x,y,radius);
   light.addColorStop(0,'rgba(0,0,0,1)');light.addColorStop(.14,'rgba(0,0,0,.84)');light.addColorStop(.48,'rgba(0,0,0,.15)');light.addColorStop(.8,'rgba(0,0,0,0)');light.addColorStop(1,'rgba(0,0,0,0)');
   ctx.fillStyle=light;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);ctx.globalCompositeOperation='source-over';
 }
 function move(e){
   if(e.pointerType==='touch'||!enabled()){clear();return}
   if(scrolling()){point={x:e.clientX,y:e.clientY};return}
   const rect=grid.getBoundingClientRect(),radius=Math.min(430,Math.max(275,win.innerWidth*.29));
   if(e.clientX<rect.left-radius||e.clientX>rect.right+radius||e.clientY<rect.top-radius||e.clientY>rect.bottom+radius){if(point)clear();return}
   point={x:e.clientX,y:e.clientY};request();
 }
 if(typeof win.IntersectionObserver==='function')io=new win.IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting)inView.add(e.target);else inView.delete(e.target)}if(point)request()},{rootMargin:'80px'});
 refresh();resize();
 observer=new win.MutationObserver(refresh);observer.observe(grid,{childList:true});
 new win.MutationObserver(()=>{refresh();if(!enabled())clear()}).observe(grid,{attributes:true,attributeFilter:['class']});
 win.addEventListener('pointermove',move,{passive:true});doc.documentElement.addEventListener('pointerleave',clear,{passive:true});
 doc.addEventListener('vault:scroll-start',()=>{if(frame)win.cancelAnimationFrame(frame);frame=0;canvas.classList.remove('active')});
 doc.addEventListener('vault:scroll-end',()=>{if(point)request()});win.addEventListener('resize',resize,{passive:true});win.addEventListener('blur',clear);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear()});
 reduced.addEventListener?.('change',clear);fine.addEventListener?.('change',()=>{clear();resize();refresh()});
 // The grid is replaced on search/status changes, and an opening modal or
 // fullscreen gallery suspends the effect immediately.
 new win.MutationObserver(()=>{if(!enabled())clear();else if(point)request()}).observe(doc.body,{attributes:true,attributeFilter:['class','style']});
 return clear;
}
if(typeof document!=='undefined')mountCardLight();
