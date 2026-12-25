import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountAnalytics} from '../dist/analytics.mjs';
const ID='G-FEJ5DH1247',KEY='av-analytics-consent-v1',ORIGIN='https://anime-vault-ina.pages.dev';
function boot({choice=null,hash='',search='',pathname='/',origin=ORIGIN,auth=false,pin=false,sessionData=new Map(),localData=null,failStorage=false}={}){
 const data=localData??new Map(),scripts=[],cookies=[],els={},callbacks={};
 if(choice!==null)data.set(KEY,choice);
 if(auth)data.set('av-prod-auth-v1','not-read-as-data');
 if(pin)data.set('av-owner-pin-v1','not-read-as-data');
 function storage(values){return {getItem:k=>{if(failStorage)throw Error('unavailable');return values.get(k)??null},setItem:(k,v)=>{if(failStorage)throw Error('unavailable');values.set(k,v)},removeItem:k=>{values.delete(k)}}}
 for(const key of ['analytics-consent','analytics-settings','analytics-decline','analytics-accept']){
   els[key]={hidden:true,listeners:{},addEventListener(type,cb){this.listeners[type]=cb},focus(){},click(){this.listeners.click?.()}};
 }
 let reloads=0;
 const doc={getElementById:id=>els[id],body:{classList:{contains:()=>false}},createElement:()=>({remove(){this.removed=true}}),head:{append(script){scripts.push(script);els[script.id]=script}}};
 Object.defineProperty(doc,'cookie',{get:()=>'_ga=abc; av_ga=xyz; auth_cookie=keep',set:v=>cookies.push(v)});
 const win={location:{origin,pathname,search,hash,hostname:new URL(origin).hostname,reload(){reloads++}},localStorage:storage(data),sessionStorage:storage(sessionData),addEventListener(type,cb){callbacks[type]=cb}};
 return {win,doc,els,data,sessionData,scripts,cookies,callbacks,api:mountAnalytics(doc,win),reloads:()=>reloads};
}
test('no explicit permission: no network calls, data layer, cookies or consent writes',()=>{
 const x=boot();assert.equal(x.els['analytics-consent'].hidden,false);assert.equal(x.scripts.length,0);
 assert.equal(x.win.dataLayer,undefined);assert.equal(x.cookies.length,0);assert.equal(x.data.has(KEY),false);
 assert.equal(x.win['ga-disable-'+ID],true);
});
test('opt-in sends one canonical page view, no ad storage or signals',()=>{
 const x=boot({hash:'#infinite-gallery'});x.els['analytics-accept'].click();x.els['analytics-accept'].click();
 assert.equal(x.scripts.length,1);assert.equal(x.scripts[0].src,'https://www.googletagmanager.com/gtag/js?id='+ID);
 assert.equal(x.scripts[0].referrerPolicy,'no-referrer');assert.equal(x.data.get(KEY),'allow');
 const rows=x.win.dataLayer.map(args=>Array.from(args));
 const events=rows.filter(row=>row[0]==='event');assert.equal(events.length,1);assert.equal(events[0][1],'page_view');
 for(const row of rows.filter(row=>['config','event'].includes(row[0]))){
   assert.equal(row[2].page_location,ORIGIN+'/');assert.equal(row[2].page_referrer,'');assert.equal(row[2].page_title,'Anime Vault | Anime Watchlist, Galleries & Release Tracker');
 }
 const config=rows.find(row=>row[0]==='config')[2];assert.equal(config.send_page_view,false);assert.equal(config.allow_google_signals,false);assert.equal(config.allow_ad_personalization_signals,false);
 const consent=rows.find(row=>row[0]==='consent')[2];for(const key of ['ad_storage','ad_user_data','ad_personalization'])assert.equal(consent[key],'denied');
});
test('decline and later revocation persist, remove tag and expire only analytics cookies',()=>{
 const x=boot();x.els['analytics-decline'].click();assert.equal(x.scripts.length,0);assert.equal(x.data.get(KEY),'decline');
 x.els['analytics-settings'].click();x.els['analytics-accept'].click();x.els['analytics-decline'].click();
 assert.equal(x.reloads(),1);assert.equal(x.scripts[0].removed,true);assert.equal(x.win['ga-disable-'+ID],true);
 assert.equal(x.data.get(KEY),'decline');assert(x.cookies.every(c=>!c.startsWith('auth_cookie=')));
});
test('direct admin, auth/session devices, unknown URL and previews are excluded even with stored consent',()=>{
 for(const options of [{hash:'#admin'},{hash:'#access_token=private'},{search:'?email=x'},{pathname:'/admin'},{origin:'http://localhost:8080'},{auth:true},{pin:true},{failStorage:true}]){
  const x=boot({choice:'allow',...options});assert.equal(x.scripts.length,0);assert.equal(x.els['analytics-settings'].hidden,true);
 }
});
test('an owner action after consent unloads tag before auth UI and safely resumes only the requested action',()=>{
 const x=boot({choice:'allow'});assert.equal(x.api.excludeOwner('auth'),true);
 assert.equal(x.reloads(),1);assert.equal(x.scripts[0].removed,true);assert.equal(x.win['ga-disable-'+ID],true);
 const y=boot({sessionData:x.sessionData,localData:x.data});assert.equal(y.scripts.length,0);
 assert.equal(y.api.takePending(),'auth');assert.equal(y.api.takePending(),null);
 assert.equal(y.api.excludeOwner('admin'),false);assert.equal(y.reloads(),0);
});
test('owner or consent changes in another tab disable active tracking',()=>{
 const x=boot({choice:'allow'});x.callbacks.storage({key:'av-prod-auth-v1',newValue:'set'});assert.equal(x.reloads(),1);
 const y=boot({choice:'allow'});y.callbacks.storage({key:KEY,newValue:'decline'});assert.equal(y.reloads(),1);
});
test('owner entry points stop analytics before rendering private workspace and avoid app restart loops',()=>{
 const app=fs.readFileSync('dist/app.js','utf8'),html=fs.readFileSync('dist/index.html','utf8'),builder=fs.readFileSync('scripts/build.mjs','utf8');
 assert.match(app,/function auth\(\)\{if\(excludeOwnerAnalytics\('auth'\)\)return;/);
 assert.match(app,/function openAdmin\(push=true\)\{\s*if\(excludeOwnerAnalytics\('admin'\)\)return;/);
 assert.match(app,/const pending=takePendingOwnerAction\(\)/);
 assert.match(html,/id="analytics-settings"[^>]* hidden/);
 assert.match(html,/id="analytics-consent"[^>]* hidden/);
 assert.match(builder,/script-src 'self' https:\/\/www.googletagmanager.com/);
 assert.doesNotMatch(builder, /https:\/\/\*\.google/);
});
