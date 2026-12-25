import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {elasticAmount,verticalElasticAmount,horizontalElasticAmount,stretchedRect,fitLensRect,nearestIndex,nearestDropIndex,statusKeyIndex,edgeScrollDelta,fragmentSource} from '../dist/selector-glass.mjs';
import {localWeight,referenceWeight,weightSample} from '../dist/text-motion.mjs';
test('lens force increases with travel, velocity or stylus pressure and is bounded',()=>{
 assert(elasticAmount(100,1)>elasticAmount(10,0));
 assert(elasticAmount(20,1,.8)>elasticAmount(20,1,.1));
 assert.equal(elasticAmount(10000,100),.48);
 assert.equal(elasticAmount(0,0),0);
});
test('horizontal and vertical glass stretch preserve labels and snap geometry',()=>{
 const base={x:15,y:5,w:100,h:40};
 const h=stretchedRect(base,'x',75,.36,550);assert(h.w>base.w&&h.h===base.h&&h.y===base.y&&h.x>base.x);
 const v=stretchedRect(base,'y',80,.36,300);assert(v.h>base.h&&v.w===base.w&&v.y>base.y);
 assert.deepEqual(stretchedRect(base,'x',0,0,550),base);
 assert.equal(nearestIndex([10,50,90],66),1);assert.equal(nearestIndex([10,50,90],200),2);
 assert.match(fragmentSource,/texture2D\(uGrid/);assert.match(fragmentSource,/lensDistance/);
});
test('variable weight remains local to the pointer radius, without a timed sweep',()=>{
 assert.equal(localWeight(0,70),985);assert.equal(localWeight(70,70),700);assert.equal(localWeight(140,70),700);
 assert(localWeight(10,70)>localWeight(35,70));assert.equal(localWeight(35,70),localWeight(35,70));
 const css=fs.readFileSync('dist/text-motion.css','utf8'),html=fs.readFileSync('dist/index.html','utf8');
 assert.match(css,/font-weight:100 1000/);assert.match(css,/vault-eyebrow-scan/);assert.match(css,/decode-glyph/);
 assert.match(html,/selector-glass\.mjs/);assert.match(html,/text-motion\.mjs/);
 assert(fs.statSync('dist/fonts/DM-Sans-Variable.woff').size>10000);
});

test('overview, infinite gallery and library use the same local-weight engine and preserve gallery accent',()=>{
 const js=fs.readFileSync('dist/text-motion.mjs','utf8'),css=fs.readFileSync('dist/text-motion.css','utf8');
 assert.match(js,/mountHeading\(document.querySelector\('\.sectionhead h2'\)\)/);
 assert.match(js,/mountHeading\(document.querySelector\('\.gallery-promo h3'\)\)/);
 assert.match(js,/mountHeading\(document.getElementById\('list-title'\)\)/);
 assert.match(css,/\.weight-accent\{color:#80eaff\}/);assert.equal(localWeight(0,70,700,1000),1000);
});

test('horizontal selector cannot acquire vertical overflow from lens canvas',()=>{
 const js=fs.readFileSync('dist/selector-glass.mjs','utf8'),css=fs.readFileSync('dist/selector-glass.css','utf8'),scroll=fs.readFileSync('dist/page-scroll.mjs','utf8');
 assert.match(css,/\.tabs\.lens-enabled\{overflow-y:hidden/);
 assert.match(js,/h:host\.clientHeight/);
 assert.match(js,/axis==='x'\?0:host\.scrollTop/);
 assert.match(js,/axis==='x'&&host\.scrollTop!==0\)host\.scrollTop=0/);
 assert.doesNotMatch(scroll,/\.sidebar,\.tabs,\.modal/);
});

test('reference serif weight only lightens letters inside the small hover radius',()=>{
 assert.equal(referenceWeight(0,100),400);
 assert.equal(referenceWeight(100,100),900);
 assert.equal(referenceWeight(300,100),900);
 assert(referenceWeight(25,100)<referenceWeight(45,100));
 assert(referenceWeight(50,100)>400);
 const css=fs.readFileSync('dist/text-motion.css','utf8'),js=fs.readFileSync('dist/text-motion.mjs','utf8');
 assert.match(css,/Vault Bodoni Display/); assert.match(js,/font\*\.98/);assert.match(js,/weightSample\(d,rad,power,steps\)/);assert.match(js,/putImageData\(out/);
});

test('vertical stretch maintains width and fits wholly within top and bottom edges',()=>{
 for(const w of [46,190])for(const h of [35,42,56]){
  const base={x:4,y:0,w,h};const top=stretchedRect(base,'y',-1000,.42,300),bottom=stretchedRect(base,'y',1000,.42,300);
  assert.equal(top.w,w);assert.equal(bottom.w,w);assert.equal(top.h,bottom.h);assert(top.h>h);
  assert(top.y>=1&&top.y+top.h<=300);assert(bottom.y>=1&&bottom.y+bottom.h<=299.0001);
  assert.equal(top.x,bottom.x);
 }
 assert.equal(verticalElasticAmount(1.25),verticalElasticAmount(-1.25));
 assert.equal(verticalElasticAmount(0),0);
 assert(verticalElasticAmount(2)>verticalElasticAmount(.2));
 assert.deepEqual(fitLensRect({x:0,y:-10,w:48,h:65},'y',280),{x:0,y:1,w:48,h:65});
});

test('single opaque weight raster uses real neighbouring font weights inside a local pixel field',()=>{
 const js=fs.readFileSync('dist/text-motion.mjs','utf8'),css=fs.readFileSync('dist/text-motion.css','utf8');
 assert.match(js,/weight-layer-heavy/);assert.doesNotMatch(js,/weight-layer-thin/);
 assert.match(js,/weightSample\(d,rad,power,steps\)/);assert.match(js,/requestAnimationFrame\(tick\)/);
 assert.match(css,/weight-active .weight-layer-heavy\{opacity:0/);
 assert.equal(weightSample(0,50,1),0);assert.equal(weightSample(50,50,1),20);assert.equal(weightSample(0,50,0),20);
 assert(weightSample(20,50,1)<weightSample(40,50,1));assert(weightSample(20,50,.5)>weightSample(20,50,1));
});
test('watched count uses a bright sky marker and deep navy ink with a matched swipe',()=>{
 const css=fs.readFileSync('dist/text-motion.css','utf8');
 assert.match(css,/#38bdf8,#7dd3fc/);assert.match(css,/color:#0a324d/);
 assert.match(css,/vault-marker-progress/);
});

test('horizontal glass never compresses its cross-axis during fast or long travel',()=>{
 for(const h of [34,40,56])for(const dx of [-1000,-350,0,350,1000])for(const f of [0,.2,.36,.48]){
   const base={x:32,y:5,w:150,h},r=stretchedRect(base,'x',dx,f,1200);
   assert.equal(r.h,h);assert.equal(r.y,5);assert(r.x>=1&&r.x+r.w<=1199.0001);
 }
 assert.equal(horizontalElasticAmount(-2),horizontalElasticAmount(2));
 assert.equal(horizontalElasticAmount(0),0);assert(horizontalElasticAmount(100)<=.36);
});

test('fast drop uses precise release coordinate including between-centre directional midpoint',()=>{
 const centers=[50,150,250,350,450,550];
 assert.equal(nearestDropIndex(centers,549,1),5);
 assert.equal(nearestDropIndex(centers,251,-1),2);
 assert.equal(nearestDropIndex(centers,300,1),3);
 assert.equal(nearestDropIndex(centers,300,-1),2);
 assert.equal(nearestDropIndex(centers,-100,-1),0);
 assert.equal(nearestDropIndex(centers,999,1),5);
 const js=fs.readFileSync('dist/selector-glass.mjs','utf8');
 assert.match(js,/const moved=d\.moved\|\|\(!cancel&&hasPosition&&Math\.abs\(p-d\.origin\)>5\)/);
 assert.match(js,/d\.last=p;forceGoal=0;updateDragGoal\(p\)/);
 assert.match(js,/setTarget\(near\(pos,drag\.direction\)\)/);
 assert.match(js,/if\(!cancel&&picked&&picked!==current\(\)\)\{picked\.click\(\)/);
});
test('horizontal filters and sidebar have independent arrow navigation with Home and End',()=>{
 assert.equal(statusKeyIndex('ArrowRight',5,6),0);
 assert.equal(statusKeyIndex('ArrowLeft',0,6),5);
 assert.equal(statusKeyIndex('Home',4,6),0);
 assert.equal(statusKeyIndex('End',1,6),5);
 assert.equal(statusKeyIndex('ArrowDown',4,6,'y'),5);
 assert.equal(statusKeyIndex('ArrowUp',0,6,'y'),5);
 assert.equal(statusKeyIndex('ArrowRight',3,6,'y'),-1);
 assert.equal(statusKeyIndex('ArrowDown',3,6),-1);
 const app=fs.readFileSync('dist/app.js','utf8'),carousel=fs.readFileSync('dist/carousel.mjs','utf8');
 assert.match(app,/b\.tabIndex=active\?0:-1/);
 assert.match(carousel,/e\.defaultPrevented\|\|e\.target\?\.closest\?\.\('#tabs'\)/);
 assert.match(app,/changeCat\(b\.dataset\.cat,!!b\.closest\('#tabs'\)\)/);
});
test('edge-scroll provides bounded and symmetric continuous drag behavior on narrow touch lanes',()=>{
 assert.equal(edgeScrollDelta(150,300,16),0);
 assert(edgeScrollDelta(300,300,16)>0);
 assert.equal(edgeScrollDelta(0,300,16),-edgeScrollDelta(300,300,16));
 assert(Math.abs(edgeScrollDelta(-100,300,1000))<=45*.64);
});

test('touch capture transfer is not cancellation and the library retains a stable scroll anchor',()=>{
 const js=fs.readFileSync('dist/selector-glass.mjs','utf8'),app=fs.readFileSync('dist/app.js','utf8'),css=fs.readFileSync('dist/carousel.css','utf8');
 assert.match(js,/lostpointercapture',e=>\{if\(e.target===host\)finish\(e,true\)\}/);
 assert.match(app,/anchor=fromTabs\|\|\(before.bottom>0&&before.top<window.innerHeight\)/);
 assert.match(app,/render\(false,true\)/);
 assert.match(app,/window.scrollBy\(\{top:shift,behavior:'instant'\}\)/);
 assert.match(app,/animate\?\.\(\[\{opacity:\.82\},\{opacity:1\}\]/);
 assert.match(css,/\.collection\{min-block-size:calc\(100dvh - 90px\)\}/);
});
