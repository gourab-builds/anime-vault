// Original WebGL liquid glass lens. The GPU samples the actual warped-grid canvas
// (the site's own backdrop layer) with a curved / chromatic displacement field.
// It does NOT capture arbitrary DOM pixels. Labels remain separate accessible DOM.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function elasticAmount(distance,speed,pressure=0,span=140){
 return clamp(Math.abs(distance)/Math.max(30,span)*.24+Math.abs(speed)*.095+Math.max(0,pressure-.5)*.16,0,.48);
}
// Horizontal navigation keeps its height; only the direction of motion
// elongates the glass, with a speed-limited force that releases at rest.
export function horizontalElasticAmount(speed,pressure=0){
 return clamp(Math.abs(speed)*.16+Math.max(0,pressure-.5)*.10,0,.36);
}
// Vertical rail stretch is speed-based and direction symmetric. It never
// squeezes the width of the selected row merely because the pointer travels.
export function verticalElasticAmount(speed,pressure=0){
 return clamp(Math.abs(speed)*.22+Math.max(0,pressure-.5)*.12,0,.42);
}
export function fitLensRect(rect,axis,limit,margin=1){
 const r={...rect},size=axis==='x'?'w':'h',offset=axis==='x'?'x':'y';
 const inset=Math.min(margin,Math.max(0,(limit-r[size])/2));
 r[size]=Math.min(r[size],Math.max(0,limit-inset*2));
 r[offset]=clamp(r[offset],inset,Math.max(inset,limit-inset-r[size]));
 return r;
}
export function stretchedRect(base,axis,delta,force,limit){
 const f=clamp(force,0,.48),r={...base};
 if(axis==='x'){r.w=base.w*(1+f);r.h=base.h;r.x=base.x+delta-(r.w-base.w)/2;r.y=base.y}
 else {r.h=base.h*(1+f);r.w=base.w;r.y=base.y+delta-(r.h-base.h)/2;r.x=base.x}
 // Both ends must remain entirely within the lane, even when fully stretched.
 return fitLensRect(r,axis,limit,1);
}
export function nearestIndex(centers,position){
 let idx=-1,best=Infinity;for(let i=0;i<centers.length;i++){let delta=Math.abs(centers[i]-position);if(delta<best){best=delta;idx=i}}return idx;
}
// The final physical pointer position, rather than the lagging painted pill
// or last pointermove, decides a drop. Midpoints follow direction.
export function nearestDropIndex(centers,position,direction=0){
 let idx=-1,best=Infinity;
 for(let i=0;i<centers.length;i++){
  const delta=Math.abs(centers[i]-position);
  if(delta<best||(delta===best&&direction>0)){best=delta;idx=i}
 }
 return idx;
}
export function statusKeyIndex(key,index,length,axis='x'){
 if(length<1)return -1;
 if(key==='Home')return 0;if(key==='End')return length-1;
 if(key===(axis==='x'?'ArrowLeft':'ArrowUp'))return (index-1+length)%length;
 if(key===(axis==='x'?'ArrowRight':'ArrowDown'))return (index+1)%length;
 return -1;
}
export function edgeScrollDelta(position,width,dt){
 const edge=Math.min(38,width*.16),left=clamp((edge-position)/edge,0,1),right=clamp((position-(width-edge))/edge,0,1);
 return (right*right-left*left)*Math.min(45,dt)*.64;
}
export const vertexSource=`attribute vec2 aPos; void main(){gl_Position=vec4(aPos,0.,1.);}`;
export const fragmentSource=`
precision mediump float;
uniform vec2 uResolution,uSize,uOrigin,uViewport;uniform vec4 uRect;uniform float uForce,uHasGrid;uniform sampler2D uGrid;
float sdRound(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+vec2(r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float lensDistance(vec2 p){vec2 halfSize=uRect.zw*.5;float r=min(14.,min(halfSize.x,halfSize.y)*.75);return sdRound(p-(uRect.xy+halfSize),halfSize,r);}
vec3 backdrop(vec2 at){
 vec2 uv=clamp(at/uViewport,0.,1.);
 // Recreate the site's cyan gradient, plus sample actual grid pixels.
 vec3 bg=mix(vec3(.038,.19,.31),vec3(.075,.43,.53),clamp(1.-length(uv-vec2(.05,.16)),0.,1.));
 bg+=vec3(.035,.04,.055)*clamp(1.-length(uv-vec2(.82,.35)),0.,1.);
 vec4 grid=texture2D(uGrid,vec2(uv.x,1.-uv.y));
 return mix(bg,grid.rgb,grid.a*uHasGrid*.92);
}
void main(){
 vec2 p=vec2(gl_FragCoord.x/uResolution.x*uSize.x,(1.-gl_FragCoord.y/uResolution.y)*uSize.y);
 float d=lensDistance(p),alpha=1.-smoothstep(-.75,.75,d);
 if(alpha<.001){gl_FragColor=vec4(0.);return;}
 vec2 n=normalize(vec2(lensDistance(p+vec2(.55,0.))-lensDistance(p-vec2(.55,0.)),lensDistance(p+vec2(0.,.55))-lensDistance(p-vec2(0.,.55)))+vec2(.00001));
 float depth=clamp(-d,0.,28.),rim=1.-smoothstep(0.,18.,depth);
 vec2 center=uRect.xy+uRect.zw*.5,local=(p-center)/max(uRect.zw,vec2(1.));
 // Lens convexity: refraction increases toward the edge, chromatic dispersion creates a narrow coloured fringe.
 vec2 bent=p+uOrigin+n*(4.+12.*rim+10.*uForce)+local*9.;
 vec3 c=backdrop(bent);
 float disperse=.9+rim*2.4;
 c.r=backdrop(bent+n*disperse).r;c.b=backdrop(bent-n*disperse).b;
 float light=clamp(dot(n,normalize(vec2(-.6,-.8)))*.5+.5,0.,1.);
 float edge=exp(-pow((depth-1.8)/2.0,2.));
 float inner=exp(-pow((depth-6.)/3.2,2.));
 float spec=pow(light,3.)*edge*.95+pow(1.-light,2.)*inner*.23;
 float core=1.-rim;
 // Bright translucent cyan lens with polarized edge highlights, without blurred text.
 vec3 tint=mix(vec3(.19,.66,.80),vec3(.78,.96,1.),clamp(.77-local.y*.36,0.,1.));
 vec3 color=mix(c,tint,.65+core*.11);
 color=mix(color,vec3(.96,1.,1.),spec*.83);
 color+=vec3(.04,.18,.22)*inner*(1.-light);
 color=clamp(color,0.,1.);
 gl_FragColor=vec4(color,alpha*(.84+.14*edge));
}`;
let gridSample=null,gridCtx=null,gridCapturedAt=-Infinity;
function sampledGrid(grid,now){if(!grid?.width||!grid?.height)return null;if(!gridSample){gridSample=document.createElement('canvas');gridCtx=gridSample.getContext('2d',{alpha:true})}if(!gridCtx)return null;if(now-gridCapturedAt>80){const w=Math.min(720,grid.width),h=Math.max(1,Math.round(grid.height*w/grid.width));if(gridSample.width!==w)gridSample.width=w;if(gridSample.height!==h)gridSample.height=h;gridCtx.clearRect(0,0,w,h);gridCtx.drawImage(grid,0,0,w,h);gridCapturedAt=now}return gridSample}
function createRenderer(canvas){
 let gl;try{gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:true,powerPreference:'low-power'})}catch{return null}if(!gl)return null;
 const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader};
 try{
  const vs=compile(gl.VERTEX_SHADER,vertexSource),fs=compile(gl.FRAGMENT_SHADER,fragmentSource),program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const at=gl.getAttribLocation(program,'aPos');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);
  const names=['uResolution','uSize','uOrigin','uViewport','uRect','uForce','uHasGrid','uGrid'],u=Object.fromEntries(names.map(k=>[k,gl.getUniformLocation(program,k)]));
  const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));gl.uniform1i(u.uGrid,0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);let gridStamp=-1;
  return (rect,force,host,grid,stamp)=>{
   if(gl.isContextLost())return false;
   const vw=window.innerWidth||1,vh=window.innerHeight||1;
   gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   let ready=0;
   if(grid?.width&&grid?.height){try{const source=sampledGrid(grid,performance.now());if(source&&stamp!==gridStamp){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gridStamp=stamp}ready=source?1:0}catch{}}
   gl.uniform2f(u.uResolution,canvas.width,canvas.height);gl.uniform2f(u.uSize,host.w,host.h);gl.uniform2f(u.uOrigin,host.left,host.top);gl.uniform2f(u.uViewport,vw,vh);gl.uniform4f(u.uRect,rect.x,rect.y,rect.w,rect.h);gl.uniform1f(u.uForce,force);gl.uniform1f(u.uHasGrid,ready);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return true;
  }
 }catch(error){console.warn('Liquid glass renderer fallback',error);return null}
}
// A software refraction fallback for WebViews/disabled GPU: same lens SDF and
// actual grid sample, only rasterizing the small selected pill's pixel bounds.
let softwareSample=null,softwareCaptureAt=-Infinity;
function createCanvasRenderer(canvas){
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return null;
 return (r,force,host,grid)=>{
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const sampled=sampledGrid(grid,performance.now());
  if(sampled&&gridCapturedAt!==softwareCaptureAt){try{softwareSample=sampled.getContext('2d').getImageData(0,0,sampled.width,sampled.height);softwareCaptureAt=gridCapturedAt}catch{}}
  const left=Math.max(0,Math.floor(r.x-1)),top=Math.max(0,Math.floor(r.y-1)),right=Math.min(canvas.width,Math.ceil(r.x+r.w+1)),bottom=Math.min(canvas.height,Math.ceil(r.y+r.h+1));
  if(right<=left||bottom<=top)return true;
  const ww=right-left,hh=bottom-top,output=ctx.createImageData(ww,hh),a=output.data,cx=r.x+r.w/2,cy=r.y+r.h/2,bx=r.w/2,by=r.h/2,rad=Math.min(14,bx*.75,by*.75),vw=Math.max(1,window.innerWidth),vh=Math.max(1,window.innerHeight);
  const sdf=(x,y)=>{const qx=Math.abs(x-cx)-bx+rad,qy=Math.abs(y-cy)-by+rad;return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-rad};
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
  function sample(x,y){
   const u=clamp(x/vw,0,1),v=clamp(y/vh,0,1),blend=clamp(1-Math.hypot(u-.05,v-.16),0,1),b=[10+9*blend,48+61*blend,79+57*blend];
   if(softwareSample){const k=(Math.min(softwareSample.height-1,Math.floor(v*softwareSample.height))*softwareSample.width+Math.min(softwareSample.width-1,Math.floor(u*softwareSample.width)))*4,g=softwareSample.data,t=g[k+3]/255*.92;return [b[0]*(1-t)+g[k]*t,b[1]*(1-t)+g[k+1]*t,b[2]*(1-t)+g[k+2]*t]}
   return b;
  }
  for(let yy=0;yy<hh;yy++)for(let xx=0;xx<ww;xx++){
   const x=left+xx+.5,y=top+yy+.5,d=sdf(x,y),alpha=1-smooth((d+.75)/1.5);if(alpha<.001)continue;
   const depth=clamp(-d,0,28),rim=1-smooth(depth/18),dx=sdf(x+.55,y)-sdf(x-.55,y),dy=sdf(x,y+.55)-sdf(x,y-.55),norm=Math.max(.001,Math.hypot(dx,dy)),nx=dx/norm,ny=dy/norm;
   const localX=(x-cx)/Math.max(r.w,1),localY=(y-cy)/Math.max(r.h,1),bend=4+12*rim+10*force,sx=host.left+x+nx*bend+localX*9,sy=host.top+y+ny*bend+localY*9,disp=.9+rim*2.4;
   const base=sample(sx,sy);base[0]=sample(sx+nx*disp,sy+ny*disp)[0];base[2]=sample(sx-nx*disp,sy-ny*disp)[2];
   const light=clamp((-nx*.6-ny*.8)*.5+.5,0,1),edge=Math.exp(-Math.pow((depth-1.8)/2,2)),inner=Math.exp(-Math.pow((depth-6)/3.2,2)),spec=light**3*edge*.95+(1-light)**2*inner*.23;
   const mix=clamp(.77-localY*.36,0,1),tint=[48+151*mix,168+77*mix,204+51*mix],factor=.65+(1-rim)*.11,i=(yy*ww+xx)*4;
   for(let c=0;c<3;c++){const mixed=base[c]*(1-factor)+tint[c]*factor;a[i+c]=clamp(mixed*(1-spec*.83)+255*spec*.83+[10,46,56][c]*inner*(1-light),0,255)}
   a[i+3]=Math.round(255*alpha*(.84+.14*edge));
  }
  ctx.putImageData(output,left,top);return true
 }
}
function mountSelector(host,axis,selector){
 if(!host)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),fallback=document.createElement('div');
 const makeCanvas=()=>{const c=document.createElement('canvas');c.className='selector-lens';c.setAttribute('aria-hidden','true');return c};let canvas=makeCanvas();fallback.className='selector-lens-fallback';fallback.setAttribute('aria-hidden','true');
 let lastPaintKey='',renderer=createRenderer(canvas),mode='webgl';if(!renderer){canvas=makeCanvas();renderer=createCanvasRenderer(canvas);mode=renderer?'canvas-refraction':'css-fallback'}let state=null,goal=null,drag=null,frame=0,last=0,force=0,forceGoal=0,stamp=0,lastGrid=0,gridUntil=0,geometry=null,suppressUntil=0,chosen=null;
 const scrolling=()=>document.documentElement.dataset.scrolling==='true';
 const items=()=>[...host.querySelectorAll(selector)],current=()=>host.querySelector(selector+'.active');
 function attach(){const layer=renderer?canvas:fallback;if(layer.parentNode!==host)host.prepend(layer);if(!host.classList.contains('lens-enabled'))host.classList.add('lens-enabled');host.dataset.lensRenderer=mode}
 function local(b){const hr=host.getBoundingClientRect(),r=b.getBoundingClientRect();return {x:r.left-hr.left,y:r.top-hr.top,w:r.width,h:r.height}}
 function measure(){const r=host.getBoundingClientRect();return {w:host.clientWidth||r.width,h:host.clientHeight||r.height,left:r.left,top:r.top}}
 function center(rect){return axis==='x'?rect.x+rect.w/2:rect.y+rect.h/2}
 function paint(){
  if(!state)return;geometry=measure();if(!geometry.w||!geometry.h)return;
  const visible=axis==='y'?fitLensRect(state,axis,geometry.h,1):state;
  const key=[mode,geometry.w,geometry.h,geometry.left,geometry.top,visible.x,visible.y,visible.w,visible.h,force,host.scrollLeft,host.scrollTop,stamp].map(v=>typeof v==='number'?v.toFixed(2):v).join(':');
  if(key===lastPaintKey)return;lastPaintKey=key;
  if(renderer){
   const dpr=mode==='webgl'?Math.min(window.devicePixelRatio||1,1.5):1,w=Math.max(1,Math.round(geometry.w*dpr)),h=Math.max(1,Math.round(geometry.h*dpr));
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
   canvas.style.width=geometry.w+'px';canvas.style.height=geometry.h+'px';canvas.style.transform='translate3d('+host.scrollLeft+'px,'+(axis==='x'?0:host.scrollTop)+'px,0)';
   if(!renderer(visible,force,geometry,document.getElementById('warped-grid'),stamp)){switchToSoftware()}
  }
  if(!renderer){fallback.style.width=visible.w+'px';fallback.style.height=visible.h+'px';fallback.style.transform='translate3d('+(visible.x+host.scrollLeft)+'px,'+(visible.y+(axis==='x'?0:host.scrollTop))+'px,0)'}
 }
 function switchToSoftware(){lastPaintKey='';canvas.remove();canvas=makeCanvas();renderer=createCanvasRenderer(canvas);mode=renderer?'canvas-refraction':'css-fallback';attach();paint()}
 function request(){if(!frame&&(!scrolling()||drag)&&!document.body.classList.contains('rail-shifting'))frame=requestAnimationFrame(tick)}
 function setGoal(){const selected=current();if(!selected)return;const r=local(selected);if(!r.w||!r.h)return;goal=r;if(!state)state={...r};if(reduced.matches&&!drag){state={...r};force=forceGoal=0;paint()}else request()}
 function tick(now){
  frame=0;if((scrolling()&&!drag)||document.body.classList.contains('rail-shifting')){last=0;return}const dt=last?Math.min(45,now-last):16;last=now;
  if(!goal||!state)return;
  let edgeMoving=false;
  if(axis==='x'&&drag?.moved){
   const m=measure(),max=Math.max(0,host.scrollWidth-host.clientWidth);
   const next=clamp(host.scrollLeft+edgeScrollDelta(drag.last-m.left,m.w,dt),0,max);
   if(Math.abs(next-host.scrollLeft)>.2){host.scrollTo({left:next,behavior:'instant'});edgeMoving=true;updateDragGoal(drag.last)}
  }
  if(drag?.moved&&now-drag.time>75&&forceGoal>0){forceGoal=0;updateDragGoal(drag.last)}
  const k=reduced.matches?1:1-Math.exp(-dt/(drag?16:64));let moving=false;
  for(const key of ['x','y','w','h']){state[key]+=(goal[key]-state[key])*k;if(Math.abs(goal[key]-state[key])<.22)state[key]=goal[key];else moving=true}
  force+=(forceGoal-force)*k; if(Math.abs(forceGoal-force)<.008)force=forceGoal;else moving=true;
  if(now-lastGrid>85&&(now<gridUntil||moving||drag)){stamp++;lastGrid=now}
  paint();if(moving||edgeMoving||now<gridUntil||(drag?.moved&&forceGoal>0))request();else last=0;
 }
 function near(pos,direction=0){const list=items(),centers=list.map(b=>center(local(b))),idx=nearestDropIndex(centers,pos,direction);return list[idx]}
 function setTarget(b){if(chosen===b)return;chosen?.classList.remove('lens-target');chosen=b;chosen?.classList.add('lens-target')}
 function down(e){
  // A new physical click is legitimate even immediately after a drag.
  suppressUntil=0;
  if(e.button!==0||drag)return;
  const active=current(),b=e.target.closest(selector);if(!active||b!==active)return;
  const original=local(active),hr=host.getBoundingClientRect(),p=axis==='x'?e.clientX:e.clientY,hl=axis==='x'?hr.left:hr.top;
  drag={id:e.pointerId,origin:p,original,hl,grabOffset:p-hl-center(original),last:p,time:performance.now(),speed:0,moved:false,direction:0};
  // Wait until the motion threshold before capturing, so a normal click behaves normally.
 }
 function updateDragGoal(p){
  if(!drag)return;
  const m=measure(),base=drag.original,pos=p-(axis==='x'?m.left:m.top),delta=pos-drag.grabOffset-center(base);
  goal=stretchedRect(base,axis,delta,forceGoal,axis==='x'?m.w:m.h);
  setTarget(near(pos,drag.direction));
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  const p=axis==='x'?e.clientX:e.clientY,delta=p-drag.origin,now=performance.now();
  if(!drag.moved&&Math.abs(delta)>5){
   drag.moved=true;try{host.setPointerCapture?.(e.pointerId)}catch{}host.classList.add('lens-dragging');
  }
  if(!drag.moved)return;
  const speed=(p-drag.last)/Math.max(5,now-drag.time);if(p!==drag.last)drag.direction=Math.sign(p-drag.last);
  drag.speed=drag.speed*.45+speed*.55;drag.time=now;drag.last=p;drag.delta=delta;
  forceGoal=reduced.matches?0:axis==='y'?verticalElasticAmount(drag.speed,e.pointerType==='pen'?e.pressure:0):horizontalElasticAmount(drag.speed,e.pointerType==='pen'?e.pressure:0);
  updateDragGoal(p);request();if(e.cancelable)e.preventDefault();
 }
 function finish(e,cancel=false){
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag,p=axis==='x'?e.clientX:e.clientY,hasPosition=Number.isFinite(p);
  // Some fast mouse/touch swipes end before a final move is delivered.
  // Recalculate from pointerup and commit exactly once, never from stale hover.
  const moved=d.moved||(!cancel&&hasPosition&&Math.abs(p-d.origin)>5);
  if(!cancel&&moved&&hasPosition){
   if(p!==d.last)d.direction=Math.sign(p-d.last);d.last=p;forceGoal=0;updateDragGoal(p);
  }
  const picked=chosen;drag=null;
  if(host.hasPointerCapture?.(e.pointerId))host.releasePointerCapture(e.pointerId);
  host.classList.remove('lens-dragging');setTarget(null);forceGoal=0;
  if(moved){
   suppressUntil=performance.now()+350;
   if(!cancel&&picked&&picked!==current()){picked.click();if(axis==='x'||!window.matchMedia('(max-width:760px)').matches)current()?.focus({preventScroll:true})}
  }
  setGoal();request();
 }
 function cancel(e){if(drag)finish({pointerId:drag.id},true)}
 function sync(){if(document.body.classList.contains('rail-shifting'))return;attach();if(!drag)setGoal()}
 document.addEventListener('vault:rail-settled',()=>{state=null;goal=null;force=forceGoal=0;sync()});
 attach();setGoal();
 new MutationObserver(sync).observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 new ResizeObserver(sync).observe(host);host.addEventListener('scroll',()=>{if(axis==='x'&&host.scrollTop!==0)host.scrollTop=0;sync()},{passive:true});window.addEventListener('resize',sync,{passive:true});
 host.addEventListener('keydown',e=>{
  const b=e.target.closest(selector),list=items(),index=list.indexOf(b);
  if(index<0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const next=statusKeyIndex(e.key,index,list.length,axis);if(next<0)return;
  e.preventDefault();e.stopPropagation();const picked=list[next];
  if(picked!==current())picked.click();if(axis==='y'&&window.matchMedia('(max-width:760px)').matches)document.querySelector('.mobile-menu')?.focus({preventScroll:true});else current()?.focus({preventScroll:true});
 });
 host.addEventListener('pointerdown',down);window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',e=>finish(e,true));// Transferring a touch's implicit capture from its button to this host
 // bubbles a lostpointercapture from the button: that is NOT a cancelled drag.
 host.addEventListener('lostpointercapture',e=>{if(e.target===host)finish(e,true)});window.addEventListener('blur',cancel);
 host.addEventListener('click',e=>{if(e.isTrusted&&e.detail!==0&&performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
 // Redraw for the moving grid only briefly; no permanent rendering loop.
 window.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||scrolling()||reduced.matches||!renderer||document.body.classList.contains('gallery-active')||document.body.classList.contains('rail-shifting'))return;const b=host.getBoundingClientRect();if(e.clientX<b.left-260||e.clientX>b.right+260||e.clientY<b.top-260||e.clientY>b.bottom+260)return;gridUntil=performance.now()+140;request()},{passive:true});
 // Scroll normally with the last settled lens texture. Refract the new
 // backdrop only once after the native scroll gesture finishes.
 document.addEventListener('vault:scroll-start',()=>{if(!drag){
   if(frame)cancelAnimationFrame(frame);frame=0;last=0;
   // Never freeze an intermediate stretched shape while a native scroll
   // pauses the renderer. Commit the selected button's resting geometry.
   if(goal&&state){state={...goal};force=forceGoal=0;paint()}
 }});
 document.addEventListener('vault:scroll-end',()=>{if(renderer&&!document.body.classList.contains('gallery-active')&&!document.body.classList.contains('rail-shifting')){gridUntil=performance.now()+45;if(!drag)setGoal();else request()}});
 reduced.addEventListener?.('change',()=>{cancel();setGoal()});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();switchToSoftware()});
}
export function mountLiquidSelectors(){mountSelector(document.querySelector('#nav'),'y','.navbutton[data-cat]');mountSelector(document.querySelector('#tabs'),'x','.tab[data-cat]')}
if(typeof document!=='undefined')mountLiquidSelectors();
