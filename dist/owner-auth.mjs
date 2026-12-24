// A local PIN is only a convenience lock after server-verified MFA.
// Authorization is always enforced by Supabase RLS; PINs only unlock the UI.
import * as data from './data.mjs';
const KEY='av-owner-pin-v1';
const enc=new TextEncoder();
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const strongPin=s=>/^\d{6,12}$/.test(s)&&!/^([0-9])\1+$/.test(s)&&!['123456','654321','000000','12345678'].includes(s);
async function digest(pin,salt){
 const base=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:310000},base,256)));
}
function pinRecord(uid){try{const p=JSON.parse(localStorage.getItem(KEY));return p?.uid===uid&&typeof p.salt==='string'&&typeof p.hash==='string'?p:null}catch{return null}}
export async function makePin(uid,pin){
 if(!strongPin(pin))throw Error('Choose a non-obvious 6–12 digit PIN.');
 const salt=hex(crypto.getRandomValues(new Uint8Array(16))),hash=await digest(pin,salt);
 localStorage.setItem(KEY,JSON.stringify({uid,salt,hash,attempts:0,lockedUntil:0}));
}
export async function unlockPin(uid,pin){
 let p=pinRecord(uid);if(!p)throw Error('Set up a PIN after signing in.');
 if(p.lockedUntil>Date.now())throw Error('Too many tries. Use your account login again or wait five minutes.');
 const got=await digest(pin,p.salt);if(got!==p.hash){p.attempts=(p.attempts||0)+1;if(p.attempts>=5){p.attempts=0;p.lockedUntil=Date.now()+5*60*1000}localStorage.setItem(KEY,JSON.stringify(p));throw Error('Incorrect PIN.')}
 p.attempts=0;p.lockedUntil=0;localStorage.setItem(KEY,JSON.stringify(p));
}
export const hasPin=uid=>!!pinRecord(uid);
export const clearPin=()=>localStorage.removeItem(KEY);
export const api=data;
