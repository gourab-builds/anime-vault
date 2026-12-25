import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountOverviewReveal,overviewRevealTiming} from '../dist/overview-reveal.mjs';
function fixture({isReduced=false,busy=false,loading=false}={}){
 let observed,mutated,busyState=busy;const events={},reducedEvents={},calls=[];
 const cards=Array.from({length:5},(_,index)=>({animate(frames,timing){const record={index,frames,timing,cancelled:false};calls.push(record);return {cancel(){record.cancelled=true}}}}));
 const stats={hasAttribute:()=>busyState,querySelectorAll:()=>cards};
 const loader={hidden:!loading};const doc={documentElement:{dataset:loading?{vaultLoading:'true'}:{}},getElementById:id=>id==='stats'?stats:loader,addEventListener(name,cb){events[name]=cb},removeEventListener(name){delete events[name]}};
 const reduced={matches:isReduced,addEventListener(name,cb){reducedEvents[name]=cb}};
 let disconnected=0;
 const win={matchMedia:()=>reduced,IntersectionObserver:class{constructor(cb){observed=cb}observe(){}disconnect(){disconnected++}},MutationObserver:class{constructor(cb){mutated=cb}observe(){}disconnect(){disconnected++}}};
 mountOverviewReveal(doc,win);
 return {calls,visible(v){observed?.([{isIntersecting:v}])},ready(){busyState=false;mutated?.()},reveal(){loader.hidden=true;delete doc.documentElement.dataset.vaultLoading;doc.documentElement.dataset.vaultRevealed='true';events['vault:revealed']?.()},reduce(){reduced.matches=true;reducedEvents.change?.()},disconnected:()=>disconnected};
}
test('only five real overview cards reveal once with short stagger and no layout properties',()=>{
 const x=fixture();x.visible(false);assert.equal(x.calls.length,0);x.visible(true);
 assert.equal(x.calls.length,5);assert.deepEqual(x.calls.map(c=>c.timing.delay),[0,50,100,150,200]);
 for(const c of x.calls){assert.equal(c.timing.duration,220);assert.deepEqual(Object.keys(c.frames[0]),['opacity','translate']);assert.equal(c.frames[0].translate,'0 6px');assert.equal(c.frames[1].translate,'0 0px')}
 x.visible(false);x.visible(true);x.ready();assert.equal(x.calls.length,5);assert.equal(x.disconnected(),2);
 assert.equal(overviewRevealTiming.rise,6);
});
test('never animate loading placeholders or under the splash',()=>{
 const x=fixture({busy:true,loading:true});x.visible(true);assert.equal(x.calls.length,0);
 x.ready();assert.equal(x.calls.length,0);x.reveal();assert.equal(x.calls.length,5);
 const y=fixture({busy:true});y.visible(true);assert.equal(y.calls.length,0);y.ready();assert.equal(y.calls.length,5);
});
test('reduced motion leaves content immediately visible, and a preference change cancels active animations',()=>{
 const x=fixture({isReduced:true});x.visible(true);assert.equal(x.calls.length,0);
 const y=fixture();y.visible(true);y.reduce();assert(y.calls.every(c=>c.cancelled));
});
test('only the main page loads the tiny native module',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),src=fs.readFileSync('dist/overview-reveal.mjs','utf8');
 assert.match(html,/src="\.\/overview-reveal\.mjs"/);assert.match(src,/getElementById\('stats'\)/);
 assert.doesNotMatch(src,/requestAnimationFrame|setInterval|React|Framer Motion dependency|scrollTop/);
});
