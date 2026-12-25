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
 assert.match(css,/\.rail-collapsed \.sidebar > \.side-brand\{padding-inline:0\}/);
 assert.match(css,/\.sidebar \.rail-toggle\{right:-14px\}/);
});
