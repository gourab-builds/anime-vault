import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('gallery modules are deferred until requested and the direct route remains supported',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),app=fs.readFileSync('dist/app.js','utf8');
 assert.doesNotMatch(html,/src="\.\/gallery\.mjs"/);
 assert.match(app,/galleryLoad\?\?=import\('\.\/gallery\.mjs'\)/);
 assert.match(app,/location\.hash==='#infinite-gallery'\)openGallery/);
});
test('production keeps personal watchlist data and third-party art copies out of static source',()=>{
 const app=fs.readFileSync('dist/app.js','utf8'),data=fs.readFileSync('dist/public-data.mjs','utf8'),html=fs.readFileSync('dist/index.html','utf8');
 assert(!fs.existsSync('dist/watchlist-data.mjs'));
 assert(!fs.existsSync('dist/posters/collection'));
 assert.doesNotMatch(app,/av-collection-v2|localStorage.setItem\(STORAGE_KEY/);
 assert.match(data,/pageSize=1000/);assert.match(data,/offset:String\(start\),limit:String\(pageSize\)/);
 assert.match(html,/as="image" href="\.\/hero\.webp" fetchpriority="high"/);
});
test('offscreen headings and inactive shadow canvas do not eagerly rasterize',()=>{
 const text=fs.readFileSync('dist/text-motion.mjs','utf8'),card=fs.readFileSync('dist/card-light.mjs','utf8');
 assert.match(text,/requestIdleCallback\(run/);assert.match(text,/if\(!cache\)build\(\)/);
 assert.match(card,/carousel-view'\)\)\{canvas.width=canvas.height=1/);
});
