import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('sidebar never flex-shrinks a glass navigation panel below its content',()=>{
 const css=fs.readFileSync('dist/responsive.css','utf8');
 assert.match(css,/\.sidebar > \.glass-rail\{flex-shrink:0\}/);
 assert.match(css,/\.sidebar > \.side-navigation\{flex:0 0 auto;min-height:max-content\}/);
 assert.match(css,/\.sidebar\{height:100vh;height:100dvh\}/);
 assert.match(css,/max-height:900px[^]*?\.sidebar\{overflow-y:auto;overflow-x:hidden/);
 assert.match(css,/max-height:860px[^]*?height:clamp\(35px,calc\(10vh - 37px\),43px\)/);
 assert.match(css,/max-width:760px[^]*?\.sidebar\{overflow:auto;overscroll-behavior-y:contain\}/);
});


test('collapsed rail centers semantic controls and removes the hidden label and count width',()=>{
 const css=fs.readFileSync('dist/responsive.css','utf8');
 assert.match(css,/\.rail-collapsed \.sidebar \.navbutton\{justify-content:center;padding-inline:0;gap:0\}/);
 assert.match(css,/\.rail-collapsed \.sidebar \.mode-copy\{max-width:0;min-width:0;padding-inline:0;margin-inline:0\}/);
 assert.match(css,/\.rail-collapsed \.sidebar \.rail-shortcut\{flex:0 0 0;border-width:0\}/);
 assert.match(css,/\.rail-collapsed \.sidebar > \.side-brand\{padding-inline:var\(--rail-brand-pad\)\}/);
 assert.match(css,/\.sidebar \.rail-toggle\{right:-14px\}/);
});


test('quick sidebar motion defers expensive carousel and tab resize processing to a single settled pass',()=>{
 const glass=fs.readFileSync('dist/glass.css','utf8'),app=fs.readFileSync('dist/app.js','utf8'),carousel=fs.readFileSync('dist/carousel.mjs','utf8');
 assert.match(glass,/--rail-speed:240ms;--rail-ease:cubic-bezier\(\.22,\.72,\.24,1\)/);
 assert.match(app,/syncSidebar\(\);railTimer=setTimeout\(done,340\)/);
 assert.match(app,/vault:rail-start/);
 assert.match(app,/vault:rail-settled/);
 assert.match(carousel,/new win.ResizeObserver\(\(\)=>\{if\(!railShifting\(\)\)refresh\(\)\}\)/);
 assert.match(carousel,/doc.addEventListener\('vault:rail-settled',\(\)=>\{grid.style.removeProperty\('--rail-carousel-width'\);refresh\(\);request\(\)\}\)/);
 assert.match(carousel,/setProperty\('--rail-carousel-width',grid.clientWidth/);
 const cards=fs.readFileSync('dist/carousel.css','utf8');assert.match(cards,/width:var\(--rail-carousel-width,100%\);max-width:none/);assert.match(cards,/contain:layout paint/);
 assert.match(carousel,/if\(isOn\(\)&&!frame&&!railShifting\(\)\)/);
});


test('logo and rail icons animate between fixed endpoints without flex-centering bounce',()=>{
 const css=fs.readFileSync('dist/responsive.css','utf8');
 assert.match(css,/--rail-closed-inner:calc\(var\(--rail-closed-width\) - var\(--rail-left-pad\) - var\(--rail-right-pad\) - 2px\)/);
 assert.match(css,/\.sidebar \.brand \.logo\{\s*position:absolute;left:calc\(var\(--rail-brand-pad\) \+ 21px\);top:50%/);
 assert.match(css,/\.rail-collapsed \.sidebar \.brand \.logo\{left:calc\(var\(--rail-closed-inner\)\/2\)\}/);
 assert.match(css,/\.rail-collapsed \.sidebar \.navbutton \.ico\{left:calc/);
 assert.match(css,/transition:left var\(--rail-speed\) var\(--rail-ease\)/);
 assert.doesNotMatch(css,/\.rail-collapsed \.sidebar \.brand\{justify-content:center/);
});
