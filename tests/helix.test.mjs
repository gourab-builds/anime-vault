import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {helixGeometry,helixPhase,hitHelix,mountHelix} from '../dist/helix-surface.mjs';
const bounds=p=>({x:(p.points[0].x+p.points[2].x)/2,y:(p.points[0].y+p.points[2].y)/2,w:Math.abs(p.points[1].x-p.points[0].x),h:Math.abs(p.points[3].y-p.points[0].y)});
test('helix has front-facing tangent planes on a continuous vertical pitch, darker rear turns and real perspective',()=>{
 const w=1080,h=864,planes=helixGeometry(w,h,0),center=planes.find(p=>p.id===0),a=planes.find(p=>p.id===-1),b=planes.find(p=>p.id===1),rear=planes.find(p=>p.id===-6);
 assert(center.front&&a.front&&b.front&&!rear.front);
 assert.equal(center.brightness,1);assert(rear.brightness<center.brightness*.28);
 assert.equal(bounds(center).x,w/2);assert.equal(bounds(center).y,h/2);
 assert(bounds(a).x<bounds(center).x&&bounds(b).x>bounds(center).x);
 assert(bounds(a).y<bounds(center).y&&bounds(b).y>bounds(center).y);
 assert(bounds(center).w>bounds(a).w&&bounds(center).h>bounds(rear).h);
 assert(planes.every((p,i)=>i===0||p.depth>=planes[i-1].depth));
 assert(planes.flatMap(p=>p.points).every(p=>p.q>0&&Number.isFinite(p.x+p.y)));
});
test('helix phase progresses continuously with both drag axes, and geometry remains bounded on phones and large screens',()=>{
 assert.equal(helixPhase(-300,0,300,450),1.45);
 assert.equal(helixPhase(0,-450,300,450),1.45);
 const a=helixGeometry(1080,864,2),b=helixGeometry(1080,864,2.001);
 const p=a.find(p=>p.id===2),q=b.find(p=>p.id===2);assert(Math.hypot(p.points[0].x-q.points[0].x,p.points[0].y-q.points[0].y)<1);
 for(const [w,h] of [[320,568],[390,844],[768,1024],[1280,720],[1920,1080]]){
   const planes=helixGeometry(w,h,10001.483);
   assert(planes.length>5&&planes.length<96);
   assert(planes.every(p=>p.points.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y))));
 }
});
test('front poster tap selects the actual nearest visible polygon and rejects empty stage',()=>{
 const p=helixGeometry(1080,864,0);
 assert.equal(hitHelix(540,432,p)?.id,0);
 assert.equal(hitHelix(0,0,p),null);
 const a=p.find(p=>p.id===1),at=bounds(a);assert.equal(hitHelix(at.x,at.y,p)?.id,1);
});
test('Canvas fallback draws a bounded two-triangle model without an animation loop',()=>{
 const made=[],ops=[];const ctx={setTransform(){},fillRect(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},clip(){},drawImage(){ops.push('draw')}};
 const doc={createElement(){const canvas={setAttribute(){},getContext(type){return type==='2d'?ctx:null}};made.push(canvas);return canvas}};
 const world={dataset:{},replaceChildren(){}},surface=mountHelix(world,doc);
 assert.equal(world.dataset.surface,'canvas-helix');surface.resize(1080,864,1);
 const frames=helixGeometry(1080,864,0).map(p=>({...p,entry:{canvas:{}}}));surface.render(frames);
 assert.equal(ops.length,frames.length*2);surface.clear();
});
test('gallery has independent spiral switch, same details and shared motion handling, alongside untouched spherical projection',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),js=fs.readFileSync('dist/gallery.mjs','utf8'),source=fs.readFileSync('dist/helix-surface.mjs','utf8');
 assert.match(html,/id="gallery-mode"[^>]+aria-pressed="false"/);
 assert.match(html,/id="gallery-helix-world"[^>]+hidden/);
 assert.match(js,/mode==='helix'.*hitHelix/);
 assert.match(js,/surface\.render\(tiles\)/);assert.match(js,/helix\.render\(helixPlanes\)/);
 assert.match(js,/wheelActive.*reduced\.matches/);assert.match(js,/function showDetails/);
 assert.match(source,/webgl-helix/);assert.match(source,/canvas-helix/);
});
