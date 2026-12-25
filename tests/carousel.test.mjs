import test from 'node:test';
import assert from 'node:assert/strict';
import {curvePose,inertiaStep,nearestIndex} from '../dist/carousel.mjs';
import {editableTarget,protectDisplay} from '../dist/display-protection.mjs';
import {readFileSync} from 'node:fs';
test('curved card wall has a straight center and mirrored perspective, with a smooth falloff',()=>{
 assert.deepEqual(curvePose(0,800),{angle:-0,scaleX:1,scaleY:1,y:0,roll:0,shift:-0,opacity:1});
 const a=curvePose(400,800),b=curvePose(-400,800);
 assert.equal(a.angle,-b.angle);assert.equal(a.roll,-b.roll);assert.equal(a.scaleX,b.scaleX);assert.equal(a.y,b.y);
 assert(a.scaleX<1&&a.y>0);assert(curvePose(1,800).y<.01);
 assert(Number.isFinite(curvePose(400,0).angle));
});
test('mouse drag glide decays without overshooting or frame-rate-dependent distance',()=>{
 const a=inertiaStep(2,32),b=inertiaStep(2,16),c=inertiaStep(b.velocity,16);
 assert(Math.abs(a.dx-b.dx-c.dx)<1e-9);
 assert(Math.abs(a.velocity-c.velocity)<1e-9);
 assert(a.velocity>0&&a.velocity<2);
 assert(inertiaStep(-1,16).dx<0);
});
test('center index uses nearest actual card and handles empty and edge values',()=>{
 assert.equal(nearestIndex([],10),-1);assert.equal(nearestIndex([100],0),0);
 assert.equal(nearestIndex([100,260,420],250),1);assert.equal(nearestIndex([100,260,420],900),2);
 assert.equal(nearestIndex([100,260,420],-50),0);
});
test('display selection and ordinary copying blocked, editing remains usable',()=>{
 const listeners=new Map(),doc={addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k),activeElement:null};
 const stop=protectDisplay(doc);let blocked=0;const plain={closest:()=>null},editable={closest:()=>({})};
 assert(!editableTarget(plain));assert(editableTarget(editable));
 for(const type of ['copy','selectstart']){
   listeners.get(type)({target:plain,preventDefault(){blocked++}});
   listeners.get(type)({target:editable,preventDefault(){blocked++}});
 }
 assert.equal(blocked,2);stop();assert.equal(listeners.size,0);
});
test('carousel keeps native directional scroll and avoids full-page wheel interception',()=>{
 const css=readFileSync('dist/carousel.css','utf8'),js=readFileSync('dist/carousel.mjs','utf8');
 assert.match(css,/overflow-x:auto;overflow-y:hidden/);assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(js,/grid.addEventListener\('wheel',stop,\{passive:true\}\)/);
 assert.doesNotMatch(js,/win.addEventListener\('wheel'/);
 assert.match(css,/input,textarea,select,\[contenteditable\]/);
});

import {motionResponse} from '../dist/carousel.mjs';
test('spotlight perspective falls smoothly away from center, with no velocity skew',()=>{
 const center=curvePose(0,1200,300),near=curvePose(300,1200,300),far=curvePose(600,1200,300),left=curvePose(-300,1200,300);
 assert(center.opacity>near.opacity&&near.opacity>far.opacity);
 assert(center.scaleX>near.scaleX&&near.scaleX>far.scaleX);
 assert(center.y<near.y&&near.y<far.y);
 assert.equal(near.shift,-left.shift);assert.equal(near.angle,-left.angle);
});
test('drag velocity smoothing responds to input and continuously decays',()=>{
 let v=0;for(let i=0;i<12;i++)v=motionResponse(v,24,16);
 assert(v>1&&v<1.5);
 for(let i=0;i<80;i++)v=motionResponse(v,0,16);
 assert.equal(v,0);
});

import {loopPosition,loopIndex} from '../dist/carousel.mjs';
test('infinite runways preserve identical logical position across both wrap boundaries',()=>{
 const first=3600,period=6200,runway=2100;
 for(const x of [first-runway-36.25,first+period+runway+59.5,first-period*5-114.125,first+period*8+.25]){
   const y=loopPosition(x,first,period,runway);assert(y>=first-runway&&y<first+period+runway);
   assert(Math.abs((y-x)/period-Math.round((y-x)/period))<1e-10);
 }
 assert.equal(loopPosition(first+period-1,first,period,runway),first+period-1);
 assert.equal(loopIndex(-1,20),19);assert.equal(loopIndex(20,20),0);assert.equal(loopIndex(0,0),-1);
});

import {keyMotion} from '../dist/carousel.mjs';
test('held arrow key glide is continuous and refresh-rate independent, then decelerates',()=>{
 const simulate=dt=>{let x=0,v=.46;for(let t=0;t<600-1e-6;t+=dt){const p=keyMotion(v,1.28,Math.min(dt,600-t),94);x+=p.dx;v=p.velocity}return [x,v]};
 const a=simulate(1000/60),b=simulate(1000/120);
 assert(Math.abs(a[0]-b[0])<1e-6);assert(a[0]>500);
 let v=a[1],last=v;for(let i=0;i<100;i++){const p=keyMotion(v,0,16,170);v=p.velocity;assert(v<last);last=v}assert(v<.001);
});

import {virtualCardBand} from '../dist/carousel.mjs';
test('virtual card hydration remains bounded across the entire logical catalog',()=>{
 for(const i of [0,1,10,350,720,726]){
  const b=virtualCardBand(i,727,3);
  assert(b.start>=0&&b.end<=727&&b.start<=i&&b.end>i);
  assert(b.end-b.start<=15&&b.retainEnd-b.retainStart<=23);
  assert(b.retainStart<=b.start&&b.retainEnd>=b.end);
 }
});
test('large carousel materializes a small band while preserving all logical IDs',()=>{
 const app=readFileSync('dist/app.js','utf8');
 const css=readFileSync('dist/carousel.css','utf8');
 assert.match(app,/collectionView==='carousel'&&list.length>80/);
 assert.match(app,/list\.map\(virtualSlot\):list\.map\(cardMarkup\)/);
 assert.match(app,/data-card-id=/);
 assert.match(app,/if\(!retain.has\(card\)&&!card.contains\(document.activeElement\)\)emptyVirtualCard/);
 assert.match(css,/poster\.poster-loading::before\{animation:none!important/);
});

test('large carousel uses bounded hydration at every viewport and cheap spotlight shading',()=>{
 const app=readFileSync('dist/app.js','utf8'),css=readFileSync('dist/carousel.css','utf8'),js=readFileSync('dist/carousel.mjs','utf8');
 assert.match(app,/function shouldVirtualizeCards\(list\)\{return collectionView==='carousel'&&list.length>80\}/);
 assert.match(css,/#cards\.carousel-view \.anime-card::after/);
 assert.match(css,/--carousel-shade,0/);
 assert.doesNotMatch(js,/brightness\(/);
});
