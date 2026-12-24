import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {lightGeometry} from '../dist/card-light.mjs';
const card={left:100,top:100,width:200,height:300};
test('cursor light casts its shadow away from the light in both axes',()=>{
 const l=lightGeometry(card,100,150,350),r=lightGeometry(card,300,350,350);
 assert(l.dx>0&&l.dy>0);assert(r.dx<0&&r.dy<0);
 assert(Math.abs(l.dx+r.dx)<1e-8&&Math.abs(l.dy+r.dy)<1e-8);
 assert(Math.hypot(l.dx,l.dy)<=58);
});
test('light directly over a card suppresses ambient shadow and centers the cast',()=>{
 const a=lightGeometry(card,200,250,300);
 assert.equal(a.dx,0);assert.equal(a.dy,0);assert.equal(a.influence,1);
 assert(a.ambient<.06);assert(a.contact<.10);
 const far=lightGeometry(card,1000,1000,300);assert.equal(far.influence,0);assert.equal(far.alpha,0);assert.equal(far.ambient,.26);
});
test('neighbouring cards receive a feathered local shadow, unaffected beyond radius',()=>{
 const near=lightGeometry(card,400,250,300),edge=lightGeometry(card,550,250,300),far=lightGeometry(card,600,250,300);
 assert(near.influence>edge.influence&&edge.influence>0);assert.equal(far.influence,0);
});
test('shadow plane preserves independent poster content and is non-interactive',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/card-light.css','utf8'),js=fs.readFileSync('dist/card-light.mjs','utf8');
 assert.match(html,/id="card-light-shadow" aria-hidden="true"/);
 assert.match(css,/pointer-events:none/);assert.match(css,/z-index:0/);
 assert.match(js,/destination-out/);assert.match(js,/createRadialGradient/);assert.match(js,/requestAnimationFrame\(draw\)/);
 assert.doesNotMatch(js,/preventDefault\(/);
});

test('soft cast shadow has no hard silhouette or additional face highlight',()=>{
 const css=fs.readFileSync('dist/card-light.css','utf8'),js=fs.readFileSync('dist/card-light.mjs','utf8'),styles=fs.readFileSync('dist/styles.css','utf8');
 const l=lightGeometry(card,420,300,350);assert(l.blur>=19);
 assert.match(js,/sc.filter='blur\('/);assert.match(js,/sc.filter='none'/);assert.match(js,/shadowCache.get\(key\)/);
 assert.doesNotMatch(css,/card-lit::after|face-light/);assert.doesNotMatch(js,/face-light/);
 assert.match(styles,/\.poster img\{object-fit:cover;object-position:center/);
 assert.doesNotMatch(styles,/\.poster img\{object-fit:contain/);
});

test('soft directional shadow remains visible against the dark grid',()=>{const l=lightGeometry(card,400,250,350);assert(l.alpha>.65&&l.cast>.4);assert(l.dx<0&&l.blur>=19)});
