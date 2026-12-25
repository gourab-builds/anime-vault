import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fetchPublicCollection} from '../dist/public-data.mjs';
const config={url:'https://example.supabase.co',key:'sb_publishable_fake'};
const row=i=>({id:'id-'+i,position:i,revision:7,payload:{title:'Anime '+i,id:'untrusted'}});
test('public collection bypasses SDK auth and uses only an anonymous, paginated GET with stable ordering',async()=>{
 const seen=[];
 const first=Array.from({length:1000},(_,i)=>row(i));
 const rows=await fetchPublicCollection(config,async(url,opts)=>{
  seen.push(Number(url.searchParams.get('offset')));
  assert.equal(url.pathname,'/rest/v1/anime_entries');
  assert.equal(url.searchParams.get('select'),'id,position,payload,revision');
  assert.equal(url.searchParams.get('order'),'position.asc,id.asc');
  assert.equal(url.searchParams.get('limit'),'1000');
  assert.equal(opts.method,'GET');assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');
  assert.equal(opts.headers.apikey,config.key);assert(!('Authorization' in opts.headers));assert(opts.signal instanceof AbortSignal);
  return {ok:true,json:async()=>seen.length===1?first:[row(1000)]};
 });
 assert.deepEqual(seen,[0,1000]);assert.equal(rows.length,1001);
 assert.deepEqual(rows.at(-1),{id:'id-1000',title:'Anime 1000',__revision:7,__position:1000});
});
test('public collection errors reject instead of showing an empty or partial library',async()=>{
 await assert.rejects(fetchPublicCollection(config,async()=>({ok:false,status:503})),/Data service unavailable/);
 await assert.rejects(fetchPublicCollection(config,async()=>({ok:true,json:async()=>({error:'invalid'})})),/Invalid collection response/);
 let seen=0;
 await assert.rejects(fetchPublicCollection(config,async()=>++seen===1?{ok:true,json:async()=>Array.from({length:1000},(_,i)=>row(i))}:{ok:false,status:403}),/Data service unavailable/);
 assert.equal(seen,2);
});
test('guest reads start early while a singleton lazy SDK retains trusted owner sessions and sign-out events',()=>{
 const data=fs.readFileSync('dist/data.mjs','utf8'),html=fs.readFileSync('dist/index.html','utf8'),app=fs.readFileSync('dist/app.js','utf8');
 assert.doesNotMatch(data,/from '\.\/vendor\/supabase\.mjs'/);
 assert.match(data,/if\(!clientPromise\)clientPromise=import\('\.\/vendor\/supabase\.mjs'\)/);
 assert.match(data,/persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'av-prod-auth-v1'/);
 assert.match(data,/client\.auth\.onAuthStateChange/);
 assert.match(app,/authApi\.onSignedOut\(/);
 assert.match(html,/<script type="module" async src="\.\/data\.mjs"><\/script>/);
 assert(html.indexOf('async src="./data.mjs"')<html.indexOf('rel="stylesheet"'));
 assert.match(data,/initialCollection\?\.catch\(\(\)=>\{\}\)/);
 assert.match(data,/return pending\?\?fetchPublicCollection\(config\)/);
});
