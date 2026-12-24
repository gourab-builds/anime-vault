// Original canvas implementation of Video 5's cursor-local gravity well.
// No dependency or user data. No animation work when idle.
export function warpPoint(x,y,cx,cy,radius,strength=1){
  const dx=x-cx,dy=y-cy,d2=dx*dx+dy*dy;
  if(radius<=0||strength<=0||d2>=radius*radius)return [x,y];
  const q=1-d2/(radius*radius),pull=.43*Math.min(1,strength)*q*q;
  return [x-dx*pull,y-dy*pull];
}
export function mountWarpedGrid(canvas,win=window,doc=document){
  if(!canvas)return;
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return; 
  const host=canvas.parentElement;
  const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  const fine=win.matchMedia('(hover: hover) and (pointer: fine)');
  let w=0,h=0,dpr=1,spacing=36,radius=230,frame=0,previous=0;
  let x=0,y=0,tx=0,ty=0,power=0,goal=0,visible=true,initialized=false,activeLens=null;
  const canWarp=()=>!reduced.matches&&fine.matches;
  const scrolling=()=>doc.documentElement?.dataset?.scrolling==='true';
  const surfaces='.glass-rail,.topbar,.stat,.anime-card,.calendar,.hero,.dialog,.tabs,.view-switch';
  function draw(){
    ctx.clearRect(0,0,w,h);ctx.lineWidth=.8;
    ctx.beginPath();const step=spacing/2;
    // Sample every half-cell, so the region bends continuously with the pointer.
    for(let gx=-spacing;gx<=w+spacing;gx+=spacing){
      if(power<=.005||Math.abs(gx-x)>=radius){ctx.moveTo(gx,-spacing);ctx.lineTo(gx,h+spacing);continue}
      for(let gy=-spacing,i=0;gy<=h+spacing;gy+=step,i++){
        const [px,py]=warpPoint(gx,gy,x,y,radius,power);
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
    }
    for(let gy=-spacing;gy<=h+spacing;gy+=spacing){
      if(power<=.005||Math.abs(gy-y)>=radius){ctx.moveTo(-spacing,gy);ctx.lineTo(w+spacing,gy);continue}
      for(let gx=-spacing,i=0;gx<=w+spacing;gx+=step,i++){
        const [px,py]=warpPoint(gx,gy,x,y,radius,power);
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
    }
    if(power>.005){
      const glow=ctx.createRadialGradient(x,y,0,x,y,radius*1.10);
      glow.addColorStop(0,'rgba(204,248,255,.38)');
      glow.addColorStop(.48,'rgba(191,241,255,.28)');
      glow.addColorStop(1,'rgba(157,224,248,.17)');
      ctx.strokeStyle=glow;
    }else ctx.strokeStyle='rgba(157,224,248,.17)';
    ctx.stroke();
  }
  function request(){if(!frame&&visible&&!scrolling())frame=win.requestAnimationFrame(tick)}
  function tick(now){
    frame=0;if(scrolling()||doc.body?.classList?.contains('rail-shifting')){previous=0;return}const dt=previous?Math.min(48,now-previous):16;previous=now;
    const ease=1-Math.exp(-dt/72),fade=1-Math.exp(-dt/120);
    x+=(tx-x)*ease;y+=(ty-y)*ease;power+=(goal-power)*fade;
    if(Math.abs(goal-power)<.003)power=goal;
    if(Math.abs(tx-x)<.4)x=tx;if(Math.abs(ty-y)<.4)y=ty;
    draw();
    if(Math.abs(goal-power)>.002||(goal>0&&(Math.abs(tx-x)>.4||Math.abs(ty-y)>.4)))request();
    else previous=0;
  }
  function resize(){
    w=win.innerWidth;h=win.innerHeight;dpr=Math.min(win.devicePixelRatio||1,1.5,Math.sqrt(1800000/Math.max(1,w*h)));
    spacing=w<=760?30:36;radius=Math.max(125,Math.min(245,w*.24));
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);host.classList.add('canvas-ready');draw();
  }
  function resetLens(){
    if(activeLens){activeLens.style.removeProperty('--lens-x');activeLens.style.removeProperty('--lens-y');activeLens=null}
  }
  function move(e){
    if(scrolling()||doc.body?.classList?.contains('rail-shifting')||doc.body?.classList?.contains('gallery-active')||!canWarp()||e.pointerType==='touch')return;
    tx=e.clientX;ty=e.clientY;
    if(!initialized||power===0){x=tx;y=ty;initialized=true}
    goal=1;request();
    const lens=e.target?.closest?.(surfaces)||null;
    if(lens!==activeLens){resetLens();activeLens=lens}
    if(activeLens){
      const rect=activeLens.getBoundingClientRect();
      if(rect.width&&rect.height){
        activeLens.style.setProperty('--lens-x',Math.round((tx-rect.left)/rect.width*100)+'%');
        activeLens.style.setProperty('--lens-y',Math.round((ty-rect.top)/rect.height*100)+'%');
      }
    }
  }
  function leave(){goal=0;request();resetLens()}
  function motionChanged(){if(!canWarp()){goal=power=0;resetLens();draw()}else request()}
  function visibility(){visible=!doc.hidden;if(!visible){if(frame)win.cancelAnimationFrame(frame);frame=0;goal=power=0;previous=0;resetLens()}else {draw();request()}}
  const pause=()=>{if(frame)win.cancelAnimationFrame(frame);frame=0;previous=0};
  const resume=()=>{resetLens();goal=0;request()};
  doc.addEventListener('vault:scroll-start',pause);doc.addEventListener('vault:scroll-end',resume);
  resize();
  win.addEventListener('resize',resize,{passive:true});
  win.addEventListener('pointermove',move,{passive:true});
  doc.documentElement.addEventListener('pointerleave',leave,{passive:true});
  win.addEventListener('blur',leave);
  doc.addEventListener('visibilitychange',visibility);
  reduced.addEventListener?.('change',motionChanged);fine.addEventListener?.('change',motionChanged);
  return ()=>{if(frame)win.cancelAnimationFrame(frame);resetLens();win.removeEventListener('resize',resize);win.removeEventListener('pointermove',move);doc.documentElement.removeEventListener('pointerleave',leave);win.removeEventListener('blur',leave);doc.removeEventListener('visibilitychange',visibility);doc.removeEventListener('vault:scroll-start',pause);doc.removeEventListener('vault:scroll-end',resume);reduced.removeEventListener?.('change',motionChanged);fine.removeEventListener?.('change',motionChanged);host.classList.remove('canvas-ready')}
}
if(typeof document!=='undefined')mountWarpedGrid(document.getElementById('warped-grid'));
