import assert from 'node:assert/strict';
import test from 'node:test';
import {wheelPixels,clampScroll,easeScroll,mountScrollActivity} from '../dist/page-scroll.mjs';
import {decodeGlyph,countUpValue,mountHeroDecode} from '../dist/text-motion.mjs';
test('scroll easing converges monotonically without overshoot at either refresh rate',()=>{
 const simulate=dt=>{let pos=0;for(let t=0;t<450-1e-7;t+=dt){pos=easeScroll(pos,700,Math.min(dt,450-t));assert(pos>=0&&pos<=700)}return pos};
 assert(Math.abs(simulate(1000/60)-simulate(1000/120))<.01);
 assert.equal(easeScroll(699.6,700,16),700);
 assert.equal(clampScroll(-50,100),0);assert.equal(clampScroll(160,100),100);
 assert.equal(wheelPixels(3,1,900),51);assert.equal(wheelPixels(1,2,900),900);
});
test('scramble reveal progresses from left to right then restores exact headline',()=>{
 const chars=Array.from('Youranimeuniverse');
 let early=chars.map((c,i)=>decodeGlyph(c,i,chars.length,0,1080,()=>0));
 assert(early.every(g=>!g.decoded&&g.text==='A'));
 let later=chars.map((c,i)=>decodeGlyph(c,i,chars.length,650));
 assert(later[0].decoded&&!later.at(-1).decoded);
 assert.equal(chars.map((c,i)=>decodeGlyph(c,i,chars.length,1080).text).join(''),'Youranimeuniverse');
 assert.deepEqual(decodeGlyph('.',0,10,0),{text:'.',decoded:true});
});

test('watched count increments, settles exactly, and animates downward when necessary',()=>{
 assert.equal(countUpValue(0,100,0),0);assert.equal(countUpValue(0,100,1100),100);
 const values=Array.from({length:12},(_,i)=>countUpValue(0,350,i*100));
 assert(values.every((n,i)=>i===0||n>=values[i-1]));assert.equal(values.at(-1),350);
 assert.equal(countUpValue(20,10,1200),10);
});

test('hero decode is a one-time load reveal without a hover replay handler',()=>{
 const body=mountHeroDecode.toString();
 assert.match(body,/frame\|\|played\|\|reduced\.matches/);
 assert.doesNotMatch(body,/pointerenter|pointermove|mouseenter|mouseover/);
 assert.match(body,/doc\.fonts\?\.ready/);
});

test('native scrolling pauses decorative rendering exactly once per gesture',()=>{
 let callback,timer=0,next=0;const events=[],timers=new Map(),doc={documentElement:{dataset:{}},dispatchEvent(e){events.push(e.type)}};
 const win={CustomEvent:class{constructor(type){this.type=type}},addEventListener(type,fn,options){assert.equal(type,'scroll');assert(options.passive);callback=fn},removeEventListener(){},setTimeout(fn,ms){assert.equal(ms,135);timers.set(++next,fn);return next},clearTimeout(id){timers.delete(id)}};
 const stop=mountScrollActivity(doc,win);callback();callback();callback();assert.deepEqual(events,['vault:scroll-start']);assert.equal(doc.documentElement.dataset.scrolling,'true');assert.equal(timers.size,1);
 const [id,fn]=[...timers][0];timers.delete(id);fn();assert.equal(doc.documentElement.dataset.scrolling,undefined);assert.deepEqual(events,['vault:scroll-start','vault:scroll-end']);stop();
});

import {readFileSync} from 'node:fs';
test('page scrolling has no custom wheel interception, animation loop or elastic transform',()=>{
 const source=readFileSync(new URL('../dist/page-scroll.mjs',import.meta.url),'utf8');
 const css=readFileSync(new URL('../dist/responsive.css',import.meta.url),'utf8');
 assert.doesNotMatch(source,/addEventListener\(['"]wheel|requestAnimationFrame|preventDefault|edgeStretch|translate3d/);
 assert.doesNotMatch(css,/data-edge-stretching|html,body\{overscroll-behavior-y:none/);
});
