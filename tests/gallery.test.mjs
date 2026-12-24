import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {completedTitles,shuffle,tileIndex,rowStride,viewportCells,dampVelocity,posterUrl,sphereProjection,hitProjected,coast,arrowVector,smoothAxis,galleryModeSwitch} from '../dist/gallery.mjs';
test('gallery uses only completed anime and shuffles without modifying input',()=>{
 const source=[{id:1,category:'Completed'},{id:2,category:'Watching'},{id:3,category:'Completed'},{id:4,category:'Planned'}];
 const filtered=completedTitles(source);assert.deepEqual(filtered.map(x=>x.id),[1,3]);
 assert.deepEqual(shuffle(filtered,()=>0).map(x=>x.id),[3,1]);assert.deepEqual(filtered.map(x=>x.id),[1,3]);
});
test('world is unbounded in both directions; every row and column includes all titles',()=>{
 for(let n=1;n<=75;n++){
  const row=Array.from({length:n},(_,i)=>tileIndex(i-100,-30,n));
  const col=Array.from({length:n},(_,i)=>tileIndex(-75,i-120,n));
  assert.equal(new Set(row).size,n);assert.equal(new Set(col).size,n);
  assert.equal(tileIndex(9,-40,n),tileIndex(9+n,-40-n,n));
  if(n>1){assert.notEqual(tileIndex(0,0,n),tileIndex(1,0,n));assert.notEqual(tileIndex(0,0,n),tileIndex(0,1,n))}
  assert(rowStride(n)>=1);
 }
 assert.equal(tileIndex(1,1,0),-1);
});
test('viewport virtualization stays bounded regardless of collection or camera distance',()=>{
 const a=viewportCells(1360,900,0,0,245,355);
 const b=viewportCells(1360,900,123456,-987654,245,355);
 assert(a.length<100&&b.length<100);assert.equal(new Set(b.map(x=>x.key)).size,b.length);
 assert(b.some(x=>x.col<0&&x.row>0));
 const mobile=viewportCells(390,844,22,-130,160,230);assert(mobile.length<75);
});
test('inertial drag slows smoothly and honors zero velocity',()=>{
 assert.equal(dampVelocity(0,16),0);let v=2;
 for(let i=0;i<200;i++){const next=dampVelocity(v,16);assert(next<v&&next>=0);v=next}assert(v<.001);
 assert(dampVelocity(-2,16)>-2);
});
test('poster URL sanitizer keeps local/HTTPS images and rejects unsafe schemes',()=>{
 const base='https://vault.example/';
 assert.equal(posterUrl('posters/1.jpg',base),'https://vault.example/posters/1.jpg');
 assert.equal(posterUrl('https://images.example/1.jpg',base),'https://images.example/1.jpg');
 assert.equal(posterUrl('javascript:alert(1)',base),'');assert.equal(posterUrl('data:text/html,hi',base),'');assert.equal(posterUrl('',base),'');
});
test('gallery is available to guests and accessible through the hub and sidebar',()=>{
 const app=fs.readFileSync('dist/app.js','utf8'),html=fs.readFileSync('dist/index.html','utf8');
 assert.match(app,/case'gallery':openGallery\(\);break/);
 assert.match(app,/function openGallery\(initialMode='sphere'\).*items\.filter\(a=>a\.category==='Completed'\)/);
 assert.match(html,/data-action="gallery"[^>]*aria-label="Infinite gallery"/);
 assert.match(html,/Explore Infinite Gallery/);
 assert.match(html,/Drag in any direction/);
 assert.match(html,/id="gallery-stage"[^>]*tabindex="0"/);
 assert.match(html,/id="gallery-list-toggle"/);
});

test('spherical wall stretches every side and both corner axes, without distorting its center',()=>{
 const w=1200,h=800,center=sphereProjection(w/2,h/2,w,h);
 assert.deepEqual(center,{x:600,y:400,a:1,b:0,c:0,d:1});
 for(const [x,y] of [[100,400],[1100,400],[600,100],[600,700],[100,100],[1100,700]]){
  const p=sphereProjection(x,y,w,h);
  assert(Math.hypot(p.x-600,p.y-400)>Math.hypot(x-600,y-400));
  assert(p.a>1&&p.d>1); assert(p.a*p.d-p.b*p.c>0);
 }
 const l=sphereProjection(100,400,w,h),r=sphereProjection(1100,400,w,h);
 assert(Math.abs(l.x+r.x-w)<1e-8);
});
test('poster clicks follow its warped position including shear at corners',()=>{
 const p=sphereProjection(1050,690,1200,800),tw=220,th=320;
 const point=(x,y)=>[p.x+p.a*x+p.c*y,p.y+p.b*x+p.d*y];
 assert(hitProjected(...point(100,140),p,tw,th));
 assert(!hitProjected(...point(130,140),p,tw,th));
 assert(!hitProjected(...point(100,190),p,tw,th));
});
test('coasting travels the same distance on different display refresh rates',()=>{
 function advance(dt){let v=2.5,pos=0;for(let t=0;t<1000-1e-6;t+=dt){const n=coast(v,Math.min(dt,1000-t));pos+=n.distance;v=n.velocity}return {pos,v}}
 const a=advance(1000/60),b=advance(1000/120);
 assert(Math.abs(a.pos-b.pos)<.00001);assert(Math.abs(a.v-b.v)<.00001);
 assert(a.pos>700&&a.pos<800);
});
test('poster wall renders on a single canvas and coalesces drag updates into animation frames',()=>{
 const js=fs.readFileSync('dist/gallery.mjs','utf8'),css=fs.readFileSync('dist/gallery.css','utf8'),surface=fs.readFileSync('dist/gallery-surface.mjs','utf8');
 assert.match(surface,/c\.className='gallery-canvas'/);
 assert.match(js,/function invalidate\(\).*requestAnimationFrame\(step\)/);
 assert.match(js,/surface\.render\(tiles\)/);assert.match(surface,/webgl-sphere/);assert.match(surface,/canvas-mesh/);
 assert.match(css,/radial-gradient\(circle at 50% 49%/);
});

import {projectSphere,unprojectSphere,meshPoints} from '../dist/gallery-surface.mjs';
test('all posters share one continuous spherical mesh, with aligned boundaries',()=>{
 const a=meshPoints(120,130,220,320,1200,800,3),b=meshPoints(340,130,220,320,1200,800,3),c=meshPoints(120,450,220,320,1200,800,3);
 for(let i=0;i<4;i++){assert.deepEqual(a[i*4+3],b[i*4]);assert.deepEqual(a[12+i],c[i]);}
});
test('inverse sphere mapping returns exact input and makes taps follow the entire curved surface',()=>{
 for(let x=-200;x<=1400;x+=100)for(let y=-200;y<=1000;y+=100){
    const p=projectSphere(x,y,1200,800),q=unprojectSphere(p.x,p.y,1200,800);
    assert(Math.abs(q.x-x)<1e-5&&Math.abs(q.y-y)<1e-5);
 }
});

test('held arrows glide continuously, diagonal speed stays normalized and opposite keys cancel',()=>{
 const a=arrowVector(new Set(['ArrowLeft'])),b=arrowVector(new Set(['ArrowLeft','ArrowUp']));
 assert(a.x>0&&a.y===0);assert(b.x>0&&b.y>0);assert(Math.abs(Math.hypot(b.x,b.y)-a.x)<1e-9);
 assert.deepEqual(arrowVector(new Set(['ArrowUp','ArrowDown'])),{x:0,y:0});
 let v=.55,pos=0;for(let i=0;i<30;i++){const next=smoothAxis(v,a.x,1000/60);assert(next.distance>0&&next.velocity>=v);pos+=next.distance;v=next.velocity}
 assert(pos>550&&pos<710);
 let release=0;for(let i=0;i<100;i++){const next=smoothAxis(v,0,1000/60,205);assert(next.distance>0&&next.velocity<v);release+=next.distance;v=next.velocity}
 assert(release>240&&release<300);assert(v<.001);
});
test('keyboard velocity integration is independent of refresh rate',()=>{
 const simulate=dt=>{let v=.55,p=0;for(let t=0;t<1000-1e-7;t+=dt){const n=smoothAxis(v,1.42,Math.min(dt,1000-t));p+=n.distance;v=n.velocity}return [p,v]};
 const a=simulate(1000/60),b=simulate(1000/120);assert(Math.abs(a[0]-b[0])<1e-6);assert(Math.abs(a[1]-b[1])<1e-6);
});

test('separate gallery launch buttons open the requested renderer and the toggle shows its destination',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),app=fs.readFileSync('dist/app.js','utf8'),gallery=fs.readFileSync('dist/gallery.mjs','utf8');
 assert.match(html,/data-action="spiral-gallery".*Explore Spiral Gallery/);assert.match(app,/case'spiral-gallery':openGallery\('helix'\)/);assert.match(app,/detail:\{items:detail,mode\}/);
 const spiral=galleryModeSwitch('sphere'),infinite=galleryModeSwitch('helix');assert.equal(spiral.label,'Spiral');assert.equal(infinite.label,'Infinite');assert.notEqual(infinite.path,spiral.path);assert.match(infinite.description,/Infinite Gallery/);assert.match(gallery,/if\(mode!==requested\)selectMode\(requested,false\)/);
});
