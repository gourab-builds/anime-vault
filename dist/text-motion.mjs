// The weight field follows the pointer position, not time or letter order.
export function localWeight(distance,radius,base=700,peak=985){
 if(!Number.isFinite(distance)||radius<=0||distance>=radius)return base;
 const t=1-Math.max(0,distance)/radius;return Math.round(base+(peak-base)*t*t*(3-2*t));
}
// Reference #7 uses a heavy high-contrast serif that becomes fine directly
// beneath the pointer. A compact falloff affects only adjacent glyphs.
export const referenceWeight=(distance,radius)=>localWeight(distance,radius,900,400);
// A single opaque ink field is sampled from closely spaced, real variable-font
// weights. This avoids overlaying a bold letter and a translucent thin letter.
export function weightSample(distance,radius,power=1,steps=20){
 const p=Math.max(0,Math.min(1,power));
 const t=radius>0?Math.max(0,1-distance/radius):0;
 return steps*(1-p*t*t*(3-2*t));
}
export function mountHeading(heading){
 if(!heading)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),fine=window.matchMedia('(hover: hover) and (pointer: fine)');
 const glyphs=[];let frame=0,last=0,power=0,target=0,px=0,py=0,cache=null,canvas=null,original=null,layoutKey='',near=false,idle=0;
 heading.classList.add('weight-heading');
 const gallery=heading.matches('.gallery-promo h3'),steps=20;
 const scratch=document.createElement('canvas'),measure=scratch.getContext('2d',{willReadFrequently:true});
 function prewarm(){
   if(idle||cache||!near||!fine.matches||reduced.matches||document.documentElement.dataset.scrolling==='true')return;
   const run=()=>{idle=0;if(near&&!cache&&fine.matches&&!reduced.matches&&document.documentElement.dataset.scrolling!=='true')build()};
   idle=typeof window.requestIdleCallback==='function'?window.requestIdleCallback(run,{timeout:450}):window.setTimeout(run,80);
 }
 function size(){
   if(!measure||!glyphs.length||document.body.classList.contains('rail-shifting'))return;
   const css=getComputedStyle(heading),fontSize=css.fontSize,loaded=document.fonts?.check?.('900 '+fontSize+' "Vault Bodoni Display"');
   const key=fontSize+':'+heading.clientWidth+':'+heading.clientHeight+':'+loaded;
   if(key===layoutKey){prewarm();return}layoutKey=key;
   const widths=new Map();
   for(const {heavy,letter} of glyphs){
     if(!widths.has(letter)){
       measure.font='400 '+fontSize+' "Vault Bodoni Display"';const a=measure.measureText(letter).width;
       measure.font='900 '+fontSize+' "Vault Bodoni Display"';const b=measure.measureText(letter).width;
       widths.set(letter,Math.max(a,b).toFixed(2)+'px');
     }
     const value=widths.get(letter);if(heavy.style.getPropertyValue('--glyph-width')!==value)heavy.style.setProperty('--glyph-width',value);
   }
   cache=null;heading.classList.remove('weight-active');if(target>0||power>0)build();else prewarm();
 }
 function build(){
   if(!canvas||!measure||!glyphs.length)return;
   const h=heading.getBoundingClientRect(),font=parseFloat(getComputedStyle(heading).fontSize)||27;
   const boxes=glyphs.map(({heavy,baseline,letter})=>({r:heavy.getBoundingClientRect(),base:baseline.getBoundingClientRect().top,letter,color:getComputedStyle(heavy).color}));
   const x=Math.floor(Math.min(...boxes.map(g=>g.r.left))-h.left-3),y=Math.floor(Math.min(...boxes.map(g=>g.r.top))-h.top-3);
   const width=Math.ceil(Math.max(...boxes.map(g=>g.r.right))-h.left-x+3),height=Math.ceil(Math.max(...boxes.map(g=>g.r.bottom))-h.top-y+3);
   if(width<1||height<1||!Number.isFinite(width+height))return;
   const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(260000/(width*height)));
   const w=Math.max(1,Math.ceil(width*dpr)),hh=Math.max(1,Math.ceil(height*dpr));
   canvas.style.left=x+'px';canvas.style.top=y+'px';canvas.style.width=width+'px';canvas.style.height=height+'px';
   canvas.width=scratch.width=w;canvas.height=scratch.height=hh;
   const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return;
   const layers=[];
   try{
     for(let i=0;i<=steps;i++){
       measure.setTransform(1,0,0,1,0,0);measure.clearRect(0,0,w,hh);measure.setTransform(dpr,0,0,dpr,0,0);
       measure.font=(400+i*500/steps)+' '+font+'px "Vault Bodoni Display"';measure.textAlign='center';measure.textBaseline='alphabetic';measure.lineWidth=.12;
       for(const g of boxes){measure.fillStyle=measure.strokeStyle=g.color;const gx=(g.r.left+g.r.right)/2-h.left-x,gy=g.base-h.top-y;measure.fillText(g.letter,gx,gy);measure.strokeText(g.letter,gx,gy)}
       layers.push(measure.getImageData(0,0,w,hh));
     }
     cache={x,y,w,h:hh,dpr,font,layers,ctx,out:ctx.createImageData(w,hh)};canvas.dataset.weightRenderer='local-raster';if(power>.001)write();
   }catch{cache=null;heading.classList.remove('weight-active')}
 }
 function split(){
   if(heading.querySelector('.weight-layer-heavy'))return;
   const value=heading.textContent.trim();if(!value)return;
   heading.setAttribute('aria-label',value);glyphs.length=0;cache=null;layoutKey='';
   original=document.createElement('span');original.className='weight-layer weight-layer-heavy';original.setAttribute('aria-hidden','true');
   for(const word of value.split(/(\s+)/)){
     if(/^\s+$/.test(word)){original.append(document.createTextNode(word));continue}
     const hw=document.createElement('span');hw.className='weight-word';
     for(const letter of Array.from(word)){
       const heavy=document.createElement('span'),baseline=document.createElement('span');heavy.className='weight-glyph';baseline.className='weight-baseline';
       if(gallery&&letter==='.')heavy.classList.add('weight-accent');
       heavy.append(document.createTextNode(letter),baseline);hw.append(heavy);glyphs.push({heavy,baseline,letter});
     }
     original.append(hw);
   }
   canvas=document.createElement('canvas');canvas.className='weight-raster';canvas.setAttribute('aria-hidden','true');
   heading.replaceChildren(original,canvas);size();
 }
 function write(){
   if(!cache){heading.classList.remove('weight-active');return}
   const {x,y,w,h,dpr,font,layers,ctx,out}=cache;
   if(power<=.001){heading.classList.remove('weight-active');return}
   const r=heading.getBoundingClientRect(),cx=(px-r.left-x)*dpr,cy=(py-r.top-y)*dpr,rad=font*.98*dpr;
   const left=Math.max(0,Math.floor(cx-rad)),right=Math.min(w-1,Math.ceil(cx+rad)),top=Math.max(0,Math.floor(cy-rad)),bottom=Math.min(h-1,Math.ceil(cy+rad));
   out.data.set(layers[steps].data);
   // Each pixel chooses its actual font weight. Interpolate only between
   // immediately neighbouring weights (25 units), retaining saturated ink.
   for(let iy=top;iy<=bottom;iy++)for(let ix=left;ix<=right;ix++){
     const d=Math.hypot(ix+.5-cx,iy+.5-cy);if(d>=rad)continue;
     const k=weightSample(d,rad,power,steps),lo=Math.floor(k),hi=Math.min(steps,lo+1),f=k-lo,j=(iy*w+ix)*4;
     const a=layers[lo].data,b=layers[hi].data,aa=a[j+3]*(1-f),ba=b[j+3]*f,alpha=aa+ba;
     if(alpha>0){out.data[j]=(a[j]*aa+b[j]*ba)/alpha;out.data[j+1]=(a[j+1]*aa+b[j+1]*ba)/alpha;out.data[j+2]=(a[j+2]*aa+b[j+2]*ba)/alpha}
     out.data[j+3]=alpha;
   }
   ctx.putImageData(out,0,0);heading.classList.add('weight-active');
 }
 function tick(now){
   frame=0;const dt=last?Math.min(40,now-last):16;last=now;
   power+=(target-power)*(1-Math.exp(-dt/32));if(Math.abs(power-target)<.008)power=target;write();
   if(Math.abs(power-target)>.001)frame=requestAnimationFrame(tick);else last=0;
 }
 function request(){if(!frame)frame=requestAnimationFrame(tick)}
 function move(e){
   if(reduced.matches||!fine.matches||e.pointerType==='touch'||document.documentElement.dataset.scrolling==='true'||document.body.classList.contains('rail-shifting'))return;
   px=e.clientX;py=e.clientY;target=1;if(!cache)build();request();
 }
 function leave(){target=0;request()}
 function reset(){if(frame)cancelAnimationFrame(frame);frame=0;target=power=0;last=0;heading.classList.remove('weight-active')}
 split();document.fonts?.ready.then(size);new ResizeObserver(size).observe(heading);new MutationObserver(split).observe(heading,{childList:true});document.addEventListener('vault:rail-settled',size);document.addEventListener('vault:scroll-start',reset);
 document.addEventListener('vault:scroll-end',prewarm);
 if(typeof IntersectionObserver==='function'){new IntersectionObserver(entries=>{near=entries[0].isIntersecting;prewarm()},{rootMargin:'140px'}).observe(heading)}
 else {near=true;prewarm()}
 heading.addEventListener('pointerenter',move,{passive:true});heading.addEventListener('pointermove',move,{passive:true});heading.addEventListener('pointerleave',leave,{passive:true});
 reduced.addEventListener?.('change',reset);fine.addEventListener?.('change',reset);
}
// Decode left to right; each character has a fixed advance reserved by the
// original text, so random glyphs never resize the hero or change line breaks.
export function decodeGlyph(original,index,count,elapsed,duration=1080,random=Math.random){
 if(!/[A-Za-z0-9]/.test(original))return {text:original,decoded:true};
 const threshold=duration*(.24+.76*(index+1)/Math.max(1,count));
 if(elapsed>=threshold)return {text:original,decoded:true};
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>?';
 return {text:alphabet[Math.floor(random()*alphabet.length)%alphabet.length],decoded:false};
}
export function mountHeroDecode(heading,doc=document,win=window){
 if(!heading)return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let glyphs=[],overlays=[],frame=0,start=0,lastTick=-1,played=false;
 const measure=doc.createElement('canvas').getContext('2d');
 function finish(){if(frame)win.cancelAnimationFrame(frame);frame=0;start=0;lastTick=-1;heading.classList.remove('decoding');for(const overlay of overlays)overlay.remove();overlays=[];glyphs=[]}
 function run(){
  if(frame||played||reduced.matches)return;finish();if(measure){const css=win.getComputedStyle(heading);measure.font=css.fontWeight+' '+css.fontSize+' '+css.fontFamily}const inks=[...heading.querySelectorAll('.hero-ink')];
  for(const ink of inks){
   const bounds=ink.getBoundingClientRect(),node=[...ink.childNodes].find(n=>n.nodeType===3);
   if(!node||!bounds.width)continue;
   const overlay=doc.createElement('span');overlay.className='decode-overlay';overlay.setAttribute('aria-hidden','true');
   const range=doc.createRange(),original=node.nodeValue||'';
   for(let i=0;i<original.length;i++){
    if(!/[A-Za-z0-9]/.test(original[i]))continue;
    range.setStart(node,i);range.setEnd(node,i+1);const r=range.getBoundingClientRect();
    const g=doc.createElement('span');g.className='decode-glyph';g.style.left=(r.left-bounds.left)+'px';g.style.width=r.width+'px';
    // Top is aligned using the natural text baseline of the original line.
    g.textContent=original[i];overlay.append(g);glyphs.push({el:g,original:original[i],width:r.width});
   }
   ink.append(overlay);overlays.push(overlay)
  }
  if(!glyphs.length){finish();return}
  heading.classList.add('decoding');played=true;start=win.performance.now();
  function tick(now){
   const elapsed=now-start;
   if(elapsed>=1080){finish();return}
   const pulse=Math.floor(elapsed/48);
   if(pulse!==lastTick){lastTick=pulse;glyphs.forEach((g,i)=>{const next=decodeGlyph(g.original,i,glyphs.length,elapsed);g.el.textContent=next.text;g.el.classList.toggle('decoded',next.decoded);const glyphWidth=measure?.measureText(next.text).width||g.width;g.el.style.transform=next.decoded?'none':'scaleX('+Math.min(1,g.width/Math.max(1,glyphWidth)).toFixed(3)+')'})}
   frame=win.requestAnimationFrame(tick)
  }
  tick(start);
 }
 // Exactly one entrance animation per page load; no pointer-triggered replay.
 Promise.resolve(doc.fonts?.ready).then(()=>{if(!played)run()});
 win.addEventListener('resize',finish,{passive:true});reduced.addEventListener?.('change',finish);
 return finish;
}
export function countUpValue(from,to,elapsed,duration=1100){
 const t=Math.max(0,Math.min(1,elapsed/duration)),eased=1-Math.pow(1-t,3);
 return Math.round(from+(to-from)*eased);
}
export function mountWatchCounter(wrapper,doc=document,win=window){
 if(!wrapper)return;
 const value=wrapper.querySelector('#hero-watch-value');if(!value)return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,started=false,visible=false,current=0,target=0;
 const read=()=>Math.max(0,Math.floor(Number(wrapper.getAttribute('data-count'))||0));
 const draw=n=>{current=n;value.textContent=n.toLocaleString('en-US')};
 function cancel(){if(frame)win.cancelAnimationFrame(frame);frame=0}
 function animate(){
   const next=read();wrapper.style.setProperty('--count-digits',Math.max(1,next.toLocaleString('en-US').length));
   if(!visible){target=next;return}
   if(started&&next===target)return;
   cancel();const first=!started;started=true;target=next;wrapper.classList.add('counter-visible');
   if(reduced.matches){draw(target);return}
   const from=first?0:current,start=win.performance.now()+(first?160:0);draw(from);
   function step(now){const elapsed=now-start;draw(countUpValue(from,target,elapsed));if(elapsed<1100)frame=win.requestAnimationFrame(step);else {draw(target);frame=0}}
   frame=win.requestAnimationFrame(step);
 }
 wrapper.setAttribute('data-counter-ready','true');target=read();draw(target);
 wrapper.style.setProperty('--count-digits',Math.max(1,target.toLocaleString('en-US').length));
 if(typeof win.IntersectionObserver==='function'){
  const observer=new win.IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){if(!started)animate();else if(read()!==target)animate()}else if(frame){cancel();draw(target)}},{threshold:.35});
  observer.observe(wrapper);
 }else{visible=true;animate()}
 new win.MutationObserver(()=>{const n=read();if(!started){target=n;draw(n);if(visible)animate()}else if(visible)animate();else{target=n;draw(n)} }).observe(wrapper,{attributes:true,attributeFilter:['data-count']});
 reduced.addEventListener?.('change',()=>{if(reduced.matches){cancel();draw(read());wrapper.classList.add('counter-visible')}});
}
if(typeof document!=='undefined'){
 const startEntrance=()=>{mountHeroDecode(document.querySelector('.hero h1'));mountWatchCounter(document.getElementById('hero-watch-count'))};
 if(document.documentElement.dataset.vaultLoading==='true')document.addEventListener('vault:revealed',startEntrance,{once:true});
 else startEntrance();
 mountHeading(document.querySelector('.sectionhead h2'));
 mountHeading(document.querySelector('.gallery-promo h3'));
 mountHeading(document.getElementById('list-title'));
}
