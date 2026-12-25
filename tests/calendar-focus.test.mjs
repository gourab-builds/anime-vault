import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {calendarFocusTarget as target} from '../dist/calendar-focus.mjs';
test('upcoming scroll centers the calendar and keeps filters within the usable viewport',()=>{
 const p={calendarTop:1100,calendarBottom:1450,filtersBottom:1600,viewportHeight:850,topInset:92,bottomInset:12,maxScroll:2500};
 const y=target(p);
 assert(p.calendarTop-y>=p.topInset);
 assert(p.filtersBottom-y<=p.viewportHeight-p.bottomInset);
 assert.equal(y,1100+175-(92+838)/2);
 const tight={...p,viewportHeight:610};const focused=target(tight);
 assert(tight.calendarTop-focused>=tight.topInset);
 assert(tight.filtersBottom-focused<=tight.viewportHeight-tight.bottomInset);
});
test('short/mobile viewports never hide a fitting calendar behind sticky header and oversized calendars start at the top',()=>{
 const p={calendarTop:1100,calendarBottom:1510,filtersBottom:1810,viewportHeight:640,topInset:80,bottomInset:12,maxScroll:2000};
 const y=target(p);assert(p.calendarTop-y>=p.topInset);assert(p.calendarBottom-y<=p.viewportHeight-p.bottomInset);
 const short={...p,viewportHeight:430};assert.equal(target(short),p.calendarTop-p.topInset);
 assert.equal(target({...short,maxScroll:750}),750);
});
test('only Upcoming launches scheduled calendar focus, other filters retain anchor and reduced motion is respected',()=>{
 const app=fs.readFileSync('dist/app.js','utf8');
 assert.match(app,/if\(c==='Upcoming'\)\{upcomingFocusFrame=requestAnimationFrame/);
 assert.match(app,/else if\(anchor\)\{const shift=tabs\.getBoundingClientRect\(\)\.top-before\.top/);
 assert.match(app,/window\.scrollTo\(\{top:target,behavior:reduced\?'instant':'smooth'\}\)/);
 assert.match(app,/cancelAnimationFrame\(upcomingFocusFrame\)/);
});

test('medium desktop Upcoming calendar can use its own available width without reducing touch targets',()=>{
 const app=fs.readFileSync('dist/app.js','utf8'),css=fs.readFileSync('dist/responsive.css','utf8');
 assert.match(app,/toggleAttribute\('data-upcoming',category==='Upcoming'\)/);
 assert.match(css,/#calendar-area\[data-upcoming\]\{container-type:inline-size\}/);
 assert.match(css,/@container \(min-width:650px\)/);
});
