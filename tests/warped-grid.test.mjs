import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {warpPoint,mountWarpedGrid} from '../dist/warped-grid.mjs';
test('gravity well is local, radial, continuous and resets when inactive',()=>{
  assert.deepEqual(warpPoint(250,0,0,0,200),[250,0]);
  assert.deepEqual(warpPoint(200,0,0,0,200),[200,0]);
  assert.deepEqual(warpPoint(0,0,0,0,200),[0,0]);
  assert.deepEqual(warpPoint(80,0,0,0,200,0),[80,0]);
  const a=warpPoint(80,0,0,0,200),b=warpPoint(-80,0,0,0,200);
  assert(a[0]>0&&a[0]<80);assert.equal(a[0],-b[0]);
  assert(warpPoint(80,0,0,0,200,.25)[0]>a[0]);
  assert(Math.abs(warpPoint(199.9,0,0,0,200)[0]-199.9)<.001);
});
function mock(){
  function emitter(){const handlers=new Map();return {handlers,addEventListener(n,f){handlers.set(n,f)},removeEventListener(n){handlers.delete(n)}}}
  const frames=new Map(),draws=[],props=new Map(),classes=new Set();
  let sequence=0,now=0,points=[];
  const fine={...emitter(),matches:true},reduce={...emitter(),matches:false};
  const ctx={clearRect(){points=[]},beginPath(){points=[]},moveTo(x,y){points.push([x,y])},lineTo(x,y){points.push([x,y])},stroke(){draws.push(points)},setTransform(){},createRadialGradient(){return {addColorStop(){}}}};
  const canvas={getContext(){return ctx},parentElement:{classList:{add(c){classes.add(c)},remove(c){classes.delete(c)}}}};
  const win={...emitter(),innerWidth:960,innerHeight:600,devicePixelRatio:3,matchMedia(q){return q.includes('reduced-motion')?reduce:fine},requestAnimationFrame(f){frames.set(++sequence,f);return sequence},cancelAnimationFrame(id){frames.delete(id)}};
  const doc={...emitter(),documentElement:emitter(),hidden:false};
  const lens={style:{setProperty(k,v){props.set(k,v)},removeProperty(k){props.delete(k)}},getBoundingClientRect(){return {left:100,top:100,width:300,height:200}}};
  function step(){const todo=[...frames];frames.clear();now+=16;for(const [,f] of todo)f(now)}
  return {canvas,win,doc,frames,draws,props,classes,reduce,fine,step,move(x,y,pointerType='mouse'){win.handlers.get('pointermove')({clientX:x,clientY:y,pointerType,target:{closest(){return lens}}})}};
}
test('grid mounts at bounded pixel density, follows local pointer, settles and stops',()=>{
  const m=mock(),unmount=mountWarpedGrid(m.canvas,m.win,m.doc);
  assert.equal(m.canvas.width,1440);assert.equal(m.canvas.height,900);
  assert(m.classes.has('canvas-ready'));assert.equal(m.frames.size,0);
  const straight=m.draws.at(-1);
  m.move(220,190);assert.equal(m.frames.size,1);assert.equal(m.props.get('--lens-x'),'40%');
  for(let i=0;i<100&&m.frames.size;i++)m.step();
  assert.notDeepEqual(m.draws.at(-1),straight);assert.equal(m.frames.size,0);
  m.doc.documentElement.handlers.get('pointerleave')();
  for(let i=0;i<100&&m.frames.size;i++)m.step();
  assert.deepEqual(m.draws.at(-1),straight);assert.equal(m.frames.size,0);assert.equal(m.props.size,0);
  m.win.innerWidth=375;m.win.innerHeight=812;m.win.handlers.get('resize')();assert.equal(m.canvas.width,563);assert.equal(m.canvas.height,1218);
  unmount();assert.equal(m.win.handlers.size,0);assert(!m.classes.has('canvas-ready'));
});
test('touch and reduced motion leave grid stationary and non-interactive',()=>{
  const m=mock();mountWarpedGrid(m.canvas,m.win,m.doc);
  m.move(180,120,'touch');assert.equal(m.frames.size,0);
  m.reduce.matches=true;m.reduce.handlers.get('change')();m.move(180,120);assert.equal(m.frames.size,0);
  assert.equal(m.props.size,0);
});
test('canvas is a decorative layer below app content and never receives events',()=>{
  const html=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/liquid.css','utf8');
  assert.match(html,/<div class="grid-layer" aria-hidden="true"><canvas id="warped-grid"><\/canvas><\/div>\s*<div class="app">/);
  assert.match(css,/\.grid-layer\{[^}]*z-index:-1;pointer-events:none/);
  assert.match(css,/body::before\{z-index:-2\}/);
});
