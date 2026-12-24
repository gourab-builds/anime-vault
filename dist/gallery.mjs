import {projectSphere,unprojectSphere,mountSurface} from './gallery-surface.mjs';
import {helixGeometry,helixPhase,hitHelix,mountHelix} from './helix-surface.mjs';
// Video 6 #3: spherical, cached-canvas poster wall with frame-rate independent motion.
// This control describes the destination, not the currently displayed gallery.
export function galleryModeSwitch(mode){
 const infinite=mode==='helix';
 return {label:infinite?'Infinite':'Spiral',description:infinite?'Switch to Infinite Gallery':'Switch to Spiral Gallery',path:infinite?'M12 12c-2-3-3-5-6-5a5 5 0 0 0 0 10c3 0 4-2 6-5s3-5 6-5a5 5 0 0 1 0 10c-3 0-4-2-6-5z':'M12 2v20M7 3c9 1 12 3 10 5-2 2-12 3-12 6 0 2 5 4 12 5M5 5c0-2 4-3 7-3m5 17c2 1 2 2 0 3'};
}
export const mod=(n,m)=>((n%m)+m)%m;
export function completedTitles(items){return items.filter(a=>a.category==='Completed')}
export function shuffle(items,random=Math.random){const out=[...items];for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
function gcd(a,b){return b?gcd(b,a%b):a}
export function rowStride(n){if(n<=1)return 1;for(let i=Math.max(1,Math.floor(n/2));i<n;i++)if(gcd(i,n)===1)return i;return 1}
export function tileIndex(col,row,n){return n>0?mod(col+row*rowStride(n),n):-1}
export function viewportCells(w,h,ox,oy,pitchX,pitchY,margin=1){
 const minC=Math.floor(-ox/pitchX)-margin,maxC=Math.ceil((w-ox)/pitchX)+margin;
 const minR=Math.floor(-oy/pitchY)-margin,maxR=Math.ceil((h-oy)/pitchY)+margin;
 const cells=[];for(let row=minR;row<=maxR;row++)for(let col=minC;col<=maxC;col++)cells.push({row,col,key:col+':'+row,x:col*pitchX,y:row*pitchY});
 return cells
}
export function dampVelocity(velocity,dt){return velocity*Math.exp(-Math.min(50,Math.max(0,dt))/310)}
export function posterUrl(raw,base){try{const url=new URL(raw,base);return raw&&(url.protocol==='https:'||url.origin===new URL(base).origin)?url.href:''}catch{return ''}}
// A radial expansion models the inside of a curved wall. Its Jacobian bends
// and stretches each poster in the direction of the curve (not a flat zoom).
export const sphereProjection=projectSphere;
export function hitProjected(x,y,p,tw,th){
 const dx=x-p.x,dy=y-p.y,det=p.a*p.d-p.b*p.c;
 if(!det)return false;
 return Math.abs((dx*p.d-dy*p.c)/det)<=tw*.5&&Math.abs((dy*p.a-dx*p.b)/det)<=th*.5;
}
export function coast(velocity,dt){
 const t=Math.min(50,Math.max(0,dt)),next=dampVelocity(velocity,t);
 return {velocity:next,distance:(velocity-next)*310};
}
// Keyboard velocity is continuous even between operating-system key-repeat
// events. Exact exponential integration makes 60 Hz and 120 Hz equivalent.
export function arrowVector(keys,speed=1.42){
 let x=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'));
 let y=Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'));
 const n=Math.hypot(x,y)||1;return {x:x/n*speed,y:y/n*speed};
}
export function smoothAxis(velocity,target,dt,tau=105){
 const t=Math.max(0,Math.min(50,dt)),f=Math.exp(-t/tau);
 return {velocity:target+(velocity-target)*f,distance:target*t+(velocity-target)*tau*(1-f)};
}
export function mountGallery(doc=document,win=window){
 const $=id=>doc.getElementById(id),root=$('infinite-gallery'),stage=$('gallery-stage'),world=$('gallery-world');if(!root||!stage||!world)return;
 const app=doc.querySelector('.app'),reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const surface=mountSurface(world,doc),helixWorld=$('gallery-helix-world');
 let mode='sphere',helix=null,helixPlanes=[],wallOffset=[-25,-85],spiralOffset=[0,0],wheelX=0,wheelY=0;
 const sprites=new Map();let titles=[],ordered=[],ox=0,oy=0,px=240,py=350,w=0,h=0,gap=9,tw=228,th=338,dpr=1;
 const held=new Set();let keyboard=false;
 let open=false,frame=0,last=0,vx=0,vy=0,drag=null,detailFocus=null,returnFocus=null,enteredByPush=false,listOpen=false,previousOverflow='',dirty=false,hovered=null;
 const element=(tag,cls,txt)=>{const x=doc.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x}
 const meta=a=>a.episodeInfo?.format==='MOVIE'&&a.total===1?'1 film · completed':a.total&&a.current!=null?a.current+' / '+a.total+' episodes':'Completed';
 function cover(a){const src=posterUrl(a.poster,win.location.href);if(!src)return null;const img=element('img');img.alt='';img.draggable=false;img.decoding='async';img.loading='lazy';img.referrerPolicy='no-referrer';img.dataset.fallback=posterUrl(a.posterFallback,win.location.href);img.src=src;return img}
 function fallbackImage(img,fail){const src=img.dataset.fallback;if(src&&img.src!==src){img.dataset.fallback='';img.src=src}else fail()}
 function labelLines(c,text,width){
   const lines=[];let line='';for(const word of String(text).split(/\s+/)){const next=line?line+' '+word:word;if(line&&c.measureText(next).width>width){lines.push(line);line=word;if(lines.length===2)break}else line=next}
   if(lines.length<2&&line)lines.push(line);
   if(lines.length===2&&lines.join(' ')!==text)lines[1]+='…';
   return lines.map(l=>{while(l.length>1&&c.measureText(l).width>width)l=l.slice(0,-2)+'…';return l});
 }
 function renderSprite(entry){
   entry.revision=(entry.revision||0)+1;
   const c=entry.canvas.getContext('2d');if(!c)return;c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
   const s=entry.canvas.width/tw;c.setTransform(s,0,0,s,0,0);c.fillStyle='#123247';c.fillRect(0,0,tw,th);
   const im=entry.img;
   if(im?.naturalWidth){const k=Math.max(tw/im.naturalWidth,th/im.naturalHeight);const iw=im.naturalWidth*k,ih=im.naturalHeight*k;c.drawImage(im,(tw-iw)*.5,(th-ih)*.5,iw,ih)}
   else {const bg=c.createLinearGradient(0,0,tw,th);bg.addColorStop(0,'#275b70');bg.addColorStop(1,'#0a2338');c.fillStyle=bg;c.fillRect(0,0,tw,th);c.font='800 '+Math.round(tw*.32)+'px sans-serif';c.fillStyle='#a8e8ff39';c.textAlign='center';c.fillText('AV',tw*.5,th*.51);c.textAlign='left'}
   const shade=c.createLinearGradient(0,th*.55,0,th);shade.addColorStop(0,'transparent');shade.addColorStop(1,'#07101bcc');c.fillStyle=shade;c.fillRect(0,th*.55,tw,th*.45);
   const fs=Math.max(12,Math.min(15,tw*.065)),pad=Math.max(9,tw*.05);
   c.font='700 '+fs+'px DM Sans, sans-serif';c.fillStyle='#f2f5f7';const lines=labelLines(c,entry.title.title,tw-pad*2);
   lines.forEach((line,i)=>c.fillText(line,pad,th-pad-13-(lines.length-1-i)*(fs+2)));
   c.font='500 '+Math.max(10,fs-3)+'px sans-serif';c.fillStyle='#d0dde6';c.fillText(meta(entry.title),pad,th-pad,tw-pad*2);
 }
 function sprite(a){
   let entry=sprites.get(a.id);if(entry){sprites.delete(a.id);sprites.set(a.id,entry);return entry}
   const tile=doc.createElement('canvas');tile.width=Math.ceil(tw*dpr);tile.height=Math.ceil(th*dpr);
   entry={canvas:tile,title:a,img:null,revision:0};sprites.set(a.id,entry);renderSprite(entry);
   const src=posterUrl(a.poster,win.location.href);
   if(src){const img=new win.Image();entry.img=img;img.decoding='async';img.referrerPolicy='no-referrer';img.crossOrigin='anonymous';img.onload=()=>{if(sprites.get(a.id)===entry){renderSprite(entry);invalidate()}};const fallback=posterUrl(a.posterFallback,win.location.href);img.onerror=()=>{if(img.crossOrigin==='anonymous'){img.removeAttribute('crossorigin');img.src=img.src;return}if(fallback&&img.src!==fallback){img.crossOrigin='anonymous';img.src=fallback}else{entry.img=null;renderSprite(entry);invalidate()}};img.src=src;if(img.complete&&img.naturalWidth)renderSprite(entry)}
   if(sprites.size>72)sprites.delete(sprites.keys().next().value);
   return entry;
 }
 function paint(){
   dirty=false;if(!open||!ordered.length||!w||!h)return;
   if(mode==='helix'&&helix){
     const phase=mod(helixPhase(ox,oy,px,py),ordered.length);
     helixPlanes=helixGeometry(w,h,phase).map(p=>{const a=ordered[mod(p.id,ordered.length)];return {...p,titleId:a.id,entry:sprite(a)}});
     helix.render(helixPlanes);return;
   }
   const periodX=px*ordered.length,periodY=py*ordered.length;
   if(Math.abs(ox)>periodX*80)ox=mod(ox,periodX);
   if(Math.abs(oy)>periodY*80)oy=mod(oy,periodY);
   const tiles=[];
   for(const cell of viewportCells(w,h,ox,oy,px,py,0)){
     const x=cell.x+ox,y=cell.y+oy;
     const corners=[[x,y],[x+tw,y],[x+tw,y+th],[x,y+th]].map(([u,v])=>sphereProjection(u,v,w,h));
     if(Math.max(...corners.map(p=>p.x))<0||Math.min(...corners.map(p=>p.x))>w||Math.max(...corners.map(p=>p.y))<0||Math.min(...corners.map(p=>p.y))>h)continue;
     const a=ordered[tileIndex(cell.col,cell.row,ordered.length)];tiles.push({entry:sprite(a),x,y,tw,th});
   }
   surface.render(tiles);
 }
 function hit(x,y){
   if(!ordered.length)return null;
   if(mode==='helix'){const p=hitHelix(x,y,helixPlanes);return p?{id:p.titleId,key:'spiral:'+p.id}:null}
   const p=unprojectSphere(x,y,w,h),col=Math.floor((p.x-ox)/px),row=Math.floor((p.y-oy)/py);
   if(p.x-ox-col*px>tw||p.y-oy-row*py>th)return null;
   const a=ordered[tileIndex(col,row,ordered.length)];return {id:a.id,key:col+':'+row};
 }
 function invalidate(){dirty=true;if(open&&!frame)frame=win.requestAnimationFrame(step)}
 function clearTiles(){sprites.clear();surface.clear();helix?.clear();helixPlanes=[]}
 function resize(){
   if(!open)return;const oldX=px,oldY=py;w=stage.clientWidth;h=stage.clientHeight;
   tw=w<500?Math.max(120,Math.round(w/2.65)):w<900?Math.round(w/4):Math.min(280,Math.max(210,Math.round(w/5.1)));
   th=Math.round(tw*1.46);gap=w<500?6:9;px=tw+gap;py=th+gap;
   if(oldX){ox=ox/oldX*px;oy=oy/oldY*py}
   dpr=Math.max(1,Math.min(win.devicePixelRatio||1,1.5,Math.sqrt(2300000/Math.max(1,w*h))));
   if(mode==='helix'){helix??=mountHelix(helixWorld,doc);helix.resize(w,h,dpr)}else surface.resize(w,h,dpr);clearTiles();paint();
 }
 function stop(){held.clear();keyboard=false;wheelX=wheelY=0;if(frame)win.cancelAnimationFrame(frame);frame=0;last=0;vx=vy=0;if(dirty&&open)paint()}
 function step(now){
   frame=0;if(!open)return;
   const active=!drag&&!reduced.matches&&(held.size||Math.hypot(vx,vy)>.012);
   const wheelActive=mode==='helix'&&!drag&&!reduced.matches&&Math.hypot(wheelX,wheelY)>.08;
   const dt=last?Math.min(50,now-last):16.67;last=now;
   if(wheelActive){
     const fraction=1-Math.exp(-dt/85),dx=wheelX*fraction,dy=wheelY*fraction;
     ox+=dx;oy+=dy;wheelX-=dx;wheelY-=dy;dirty=true;
   }
   if(active){
     let a,b;
     if(held.size){const target=arrowVector(held);a=smoothAxis(vx,target.x,dt);b=smoothAxis(vy,target.y,dt)}
     else if(keyboard){a=smoothAxis(vx,0,dt,205);b=smoothAxis(vy,0,dt,205)}
     else {a=coast(vx,dt);b=coast(vy,dt)}
     ox+=a.distance;oy+=b.distance;vx=a.velocity;vy=b.velocity;dirty=true;
   }
   if(dirty)paint();
   if(!drag&&!reduced.matches&&(held.size||Math.hypot(vx,vy)>.012||Math.hypot(wheelX,wheelY)>.08))frame=win.requestAnimationFrame(step);
   else if(!drag){vx=vy=wheelX=wheelY=0;last=0;keyboard=false}
 }
 function keyDown(e){
   if(!open||listOpen||drag||!ordered.length||!e.key.startsWith('Arrow'))return;
   if(e.target?.closest?.('input,textarea,select,[contenteditable]'))return;
   e.preventDefault();
   if(reduced.matches){
     if(e.repeat)return;const v=arrowVector(new Set([e.key]),1);
     ox+=v.x*px*.65;oy+=v.y*py*.55;invalidate();return;
   }
   if(held.has(e.key))return;
   wheelX=wheelY=0;
   if(!held.size){
     keyboard=true;last=0;
     const v=arrowVector(new Set([e.key]),.55);
     vx=v.x;vy=v.y; // responsive on a short tap, then smooth release
   }
   held.add(e.key);hovered=null;invalidate();
 }
 function keyUp(e){if(held.delete(e.key)){e.preventDefault();invalidate()}}
 function glide(){if(!reduced.matches&&Math.hypot(vx,vy)>.035){last=0;invalidate()}else stop()}
 function down(e){
   if(!open||e.button!==0||drag||!ordered.length)return;stop();const tile=hit(e.clientX,e.clientY);hovered=null;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,t:e.timeStamp,moved:false,tile:tile?.id||null};
   stage.setPointerCapture?.(e.pointerId);stage.classList.add('dragging');stage.focus({preventScroll:true});e.preventDefault();invalidate();
 }
 function move(e){
   if(!open)return;
   if(!drag){if(e.pointerType!=='touch'&&!vx&&!vy){const k=hit(e.clientX,e.clientY)?.key??null;if(k!==hovered){hovered=k;stage.style.cursor=k?'grab':''}}return}
   if(drag.id!==e.pointerId)return;
   const t=e.timeStamp,dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(2,t-drag.t);
   if(!drag.moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>5){drag.moved=true;ox+=e.clientX-drag.startX;oy+=e.clientY-drag.startY}
   else if(drag.moved){ox+=dx;oy+=dy}
   if(drag.moved){const limit=v=>Math.max(-5,Math.min(5,v));const alpha=1-Math.exp(-dt/24);vx+=(limit(dx/dt)-vx)*alpha;vy+=(limit(dy/dt)-vy)*alpha;invalidate()}
   drag.x=e.clientX;drag.y=e.clientY;drag.t=t;e.preventDefault();
 }
 function end(e,cancel=false){
   if(!drag||(e&&drag.id!==e.pointerId))return;
   const was=drag;drag=null;stage.classList.remove('dragging');if(e&&stage.hasPointerCapture?.(e.pointerId))stage.releasePointerCapture(e.pointerId);
   if(cancel){stop();return}
   if(!was.moved){stop();if(was.tile)showDetails(was.tile,stage);return}
   if(e&&e.timeStamp-was.t>120){stop();return}glide();
 }
 function wheel(e){if(!open||!ordered.length||drag||e.ctrlKey)return;e.preventDefault();held.clear();keyboard=false;vx=vy=0;hovered=null;const unit=e.deltaMode===1?16:e.deltaMode===2?h:1;const dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX,dy=e.shiftKey&&!e.deltaX?0:e.deltaY;
   if(mode==='helix'&&!reduced.matches){wheelX=Math.max(-w*2,Math.min(w*2,wheelX-dx*unit));wheelY=Math.max(-h*2,Math.min(h*2,wheelY-dy*unit));}
   else {last=0;ox-=dx*unit;oy-=dy*unit}
   invalidate();
 }
 function rebuildList(){
   const container=$('gallery-list-items');container.replaceChildren();
   ordered.forEach(a=>{const b=element('button','gallery-list-item');b.type='button';const img=cover(a);if(img){img.onerror=()=>fallbackImage(img,()=>img.remove());b.append(img)}const text=element('span');text.append(element('b','',a.title),element('small','',meta(a)));b.append(text);b.addEventListener('click',()=>showDetails(a.id,b));container.append(b)});
 }
 function showDetails(id,focusFrom){
   const a=titles.find(t=>t.id===id);if(!a)return;stop();detailFocus=focusFrom||stage;
   const content=$('gallery-detail-content');content.replaceChildren();
   const panel=element('div','gallery-detail-main'),img=cover(a),fallback=element('div','gallery-detail-fallback','AV');
   if(img){img.loading='eager';img.onerror=()=>fallbackImage(img,()=>img.replaceWith(fallback));panel.append(img)}else panel.append(fallback);
   const copy=element('div');copy.append(element('div','gallery-completed','COMPLETED'));
   const title=element('h2','',a.title);title.id='gallery-detail-title';copy.append(title,element('p','',a.total?meta(a):'Episode count not available'),element('p','','Watched collection entry'));
   if(a.episodeInfo)copy.append(element('p','','Matched release: '+a.episodeInfo.title+(a.episodeInfo.year?' ('+a.episodeInfo.year+')':'')+' · counts apply to this release.'));if(a.notes)copy.append(element('p','',a.notes));panel.append(copy);content.append(panel);
   $('gallery-detail').hidden=false;stage.inert=true;$('gallery-list').inert=true;root.querySelector('.gallery-hud').inert=true; $('gallery-detail-close').focus();
 }
 function closeDetails(){if($('gallery-detail').hidden)return;$('gallery-detail').hidden=true;stage.inert=false;$('gallery-list').inert=false;root.querySelector('.gallery-hud').inert=false;detailFocus?.focus?.({preventScroll:true});detailFocus=null}
 function toggleList(force){listOpen=force??!listOpen;$('gallery-list').hidden=!listOpen;$('gallery-list-toggle').setAttribute('aria-expanded',String(listOpen));if(listOpen){stop();$('gallery-list-items').querySelector('button')?.focus()}else stage.focus({preventScroll:true})}
 function selectMode(next,focus=true){
   if(next===mode||!helixWorld)return;
   if(drag)end(null,true);stop();
   if(mode==='sphere')wallOffset=[ox,oy];else spiralOffset=[ox,oy];
   mode=next;[ox,oy]=mode==='helix'?spiralOffset:wallOffset;hovered=null;
   world.hidden=mode==='helix';helixWorld.hidden=mode!=='helix';root.classList.toggle('helix-mode',mode==='helix');
   $('gallery-mode')?.setAttribute('aria-pressed',String(mode==='helix'));
   const nextControl=galleryModeSwitch(mode);
   if($('gallery-mode')){$('gallery-mode').title=nextControl.description;$('gallery-mode').setAttribute('aria-label',nextControl.description)}
   if($('gallery-mode-label'))$('gallery-mode-label').textContent=nextControl.label;
   $('gallery-mode-icon')?.setAttribute('d',nextControl.path);
   if($('gallery-heading-label'))$('gallery-heading-label').textContent=mode==='helix'?'Spiral gallery':'Infinite gallery';
   if($('gallery-instruction-label'))$('gallery-instruction-label').textContent=mode==='helix'?'Drag or scroll to turn the spiral':'Drag in any direction';
   stage.setAttribute('aria-label',mode==='helix'?'3D spiral of completed posters. Drag, scroll, or hold arrow keys to turn.':'Draggable poster wall. Hold arrow keys to glide.');
   resize();if(focus)stage.focus({preventScroll:true});
 }
 function rerandomize(){if(!ordered.length)return;stop();ordered=shuffle(titles);[ox,oy]=mode==='helix'?[0,0]:[-35,-95];hovered=null;clearTiles();paint();rebuildList()}
 function openGallery(data,initialMode='sphere'){
   if(open)return;
   titles=completedTitles(Array.isArray(data)?data:[]);ordered=shuffle(titles);
   open=true;returnFocus=doc.activeElement;previousOverflow=doc.body.style.overflow;doc.body.classList.add('gallery-active');doc.body.style.overflow='hidden';app.inert=true;root.hidden=false;
   $('gallery-count').textContent=titles.length+' unique completed '+(titles.length===1?'title':'titles');
   $('gallery-empty').hidden=!!titles.length;$('gallery-stage').hidden=!titles.length;$('gallery-instruction').hidden=!titles.length;$('gallery-shuffle').disabled=!titles.length;$('gallery-list-toggle').disabled=!titles.length;if($('gallery-mode'))$('gallery-mode').disabled=!titles.length;
   $('gallery-list').hidden=true;listOpen=false;closeDetails();wallOffset=[-25,-85];spiralOffset=[0,0];[ox,oy]=mode==='helix'?spiralOffset:wallOffset;const requested=initialMode==='helix'?'helix':'sphere';if(mode!==requested)selectMode(requested,false);else resize();rebuildList();
   if(win.location.hash!=='#infinite-gallery'){win.history.pushState({animeVaultGallery:true},'', '#infinite-gallery');enteredByPush=true}else enteredByPush=!!win.history.state?.animeVaultGallery;
   (titles.length?stage:$('gallery-empty-back')).focus({preventScroll:true});
 }
 function closeGallery(fromHistory=false){
   if(!open)return;closeDetails();stop();if(drag)end(null,true);open=false;clearTiles();root.hidden=true;doc.body.classList.remove('gallery-active');doc.body.style.overflow=previousOverflow;app.inert=false;
   returnFocus?.focus?.({preventScroll:true});returnFocus=null;
   if(!fromHistory&&win.location.hash==='#infinite-gallery'){
     if(enteredByPush)win.history.back();
     else win.history.replaceState(null,'',win.location.pathname+win.location.search);
   }
   enteredByPush=false;
 }
 function route(){if(win.location.hash==='#infinite-gallery'){if(!open)doc.dispatchEvent(new CustomEvent('vault:gallery-request'))}else if(open)closeGallery(true)}
 stage.addEventListener('pointerleave',()=>{if(!drag&&hovered){hovered=null;invalidate()}});stage.addEventListener('pointerdown',down);stage.addEventListener('pointermove',move);stage.addEventListener('pointerup',e=>end(e));stage.addEventListener('pointercancel',e=>end(e,true));stage.addEventListener('lostpointercapture',e=>end(e,true));stage.addEventListener('wheel',wheel,{passive:false});stage.addEventListener('dragstart',e=>e.preventDefault());
 win.addEventListener('keyup',keyUp);win.addEventListener('resize',resize,{passive:true});win.addEventListener('blur',()=>{if(drag)end(null,true);stop()});win.addEventListener('popstate',route);win.addEventListener('hashchange',route);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});
 $('gallery-back').addEventListener('click',()=>closeGallery());$('gallery-empty-back').addEventListener('click',()=>closeGallery());$('gallery-mode')?.addEventListener('click',()=>selectMode(mode==='helix'?'sphere':'helix'));$('gallery-shuffle').addEventListener('click',rerandomize);$('gallery-list-toggle').addEventListener('click',()=>toggleList());$('gallery-detail-close').addEventListener('click',closeDetails);
 $('gallery-detail').addEventListener('click',e=>{if(e.target===$('gallery-detail'))closeDetails()});
 win.addEventListener('keydown',e=>{
   if(!open)return;
   if(!$('gallery-detail').hidden){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeDetails()}else if(e.key==='Tab'){e.preventDefault();$('gallery-detail-close').focus()}return}
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(listOpen)toggleList(false);else closeGallery();return}
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))keyDown(e)
   if(e.key==='Tab'){const focusables=[...root.querySelectorAll('button:not([disabled]),[tabindex="0"]')].filter(x=>!x.closest('[hidden]'));if(focusables.length){const a=focusables[0],b=focusables.at(-1);if(e.shiftKey&&doc.activeElement===a){e.preventDefault();b.focus()}else if(!e.shiftKey&&doc.activeElement===b){e.preventDefault();a.focus()}}}
 });
 reduced.addEventListener?.('change',()=>{if(reduced.matches)stop()});doc.addEventListener('vault:gallery-open',e=>{const payload=e.detail;openGallery(Array.isArray(payload)?payload:payload?.items,payload?.mode)});
 route();
}
if(typeof document!=='undefined')mountGallery();
