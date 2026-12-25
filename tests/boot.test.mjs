import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {waitForCritical,waitForAppReady} from '../dist/boot.mjs';
test('the loader resolves immediately when critical assets finish rather than imposing a fake progress delay',async()=>{
 let ended=false;const result=await waitForCritical([Promise.resolve('ready')],1000,()=>12,id=>{assert.equal(id,12);ended=true});
 assert.deepEqual(result,[{status:'fulfilled',value:'ready'}]);assert(ended);
});
test('slow or failed hero assets cannot stall entry forever',async()=>{
 let timeout;const result=waitForCritical([new Promise(()=>{})],1250,(f,ms)=>{assert.equal(ms,1250);timeout=f;return 8},()=>{});
 timeout();assert.equal(await result,'budget-exhausted');
 const rejected=await waitForCritical([Promise.reject(Error('decode failed'))],1000,()=>1,()=>{});
 assert.equal(rejected[0].status,'rejected');
});
test('critical splash is embedded before styles, while entrance motions and the offscreen library wait for reveal',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),app=fs.readFileSync('dist/app.js','utf8'),text=fs.readFileSync('dist/text-motion.mjs','utf8');
 assert(html.indexOf('data-vault-loading')<html.indexOf('rel="stylesheet"'));
 assert.match(html,/id="vault-loader" role="status"/);
 assert.match(html,/prefers-reduced-motion:reduce/);
 assert.match(html,/vault-loader-retry/);
 assert.match(app,/async function initialize\(\)\{try\{items=await authApi.loadCollection\(\);apiReady=true;render\(true\)/);
 assert.match(app,/new window.IntersectionObserver/);
 assert.match(app,/finishPendingCards\(\)/);
 assert.match(text,/addEventListener\('vault:revealed',startEntrance,\{once:true\}\)/);
});


test('asynchronous collection-ready event releases the loader without waiting for watchdog',async()=>{
 const doc=new EventTarget();doc.documentElement={dataset:{}};
 let cleared=false;const win={setTimeout:()=>13,clearTimeout:id=>{assert.equal(id,13);cleared=true}};
 const pending=waitForAppReady(doc,win);
 doc.documentElement.dataset.vaultAppReady='true';doc.dispatchEvent(new Event('vault:app-ready'));
 assert.equal(await pending,'ready');assert(cleared);
});
test('slow backend does not hold the entire interface beyond the short splash budget',async()=>{
 const doc=new EventTarget();doc.documentElement={dataset:{}};let finish;
 const win={setTimeout:(fn,ms)=>{assert.equal(ms,1600);finish=fn;return 9},clearTimeout:()=>{}};
 const pending=waitForAppReady(doc,win);finish();assert.equal(await pending,'background');
});
test('production startup signals readiness and avoids the former eight-second watchdog',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),app=fs.readFileSync('dist/app.js','utf8');
 assert.match(app,/dispatchEvent\(new Event\('vault:app-ready'\)\)/);
 assert.doesNotMatch(html,/},8000\)/);
});

test('hero headline preserves glyph overhang and end padding while the decode overlay remains intact',()=>{
 const motion=fs.readFileSync('dist/text-motion.css','utf8'),responsive=fs.readFileSync('dist/responsive.css','utf8'),html=fs.readFileSync('dist/index.html','utf8');
 assert.match(motion,/\.hero h1 \.hero-line\{[^}]*overflow:visible;[^}]*padding-inline-end:max\(5px,\.09em\)/);
 assert.match(motion,/\.hero h1 \.decode-overlay\{position:absolute;inset:0;pointer-events:none/);
 assert.match(responsive,/\.hero-inner\{max-width:100%;min-width:0\}/);
 assert.match(html,/<h1 aria-label="My anime universe\."><span class="hero-line"><span class="hero-ink">My anime<\/span><\/span><br>/);
});
