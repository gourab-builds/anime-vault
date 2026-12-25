// Real remote storage. No production entry is read from or saved to localStorage.
import {config} from './config.mjs';
import {fetchPublicCollection,unpack} from './public-data.mjs';
// The catalog is public and read-only. It must never depend on restoring an
// owner auth session, which can be slow in WebKit on first load. Start the
// request when the async entrypoint runs while the rest of the UI downloads.
let initialCollection=typeof document!=='undefined'?fetchPublicCollection(config):null;
initialCollection?.catch(()=>{}); // initialize() reports errors through the UI.
export function loadCollection(){
 const pending=initialCollection;
 initialCollection=null;
 return pending??fetchPublicCollection(config);
}
// Keep a single SDK client and existing storage key for owner operations.
// The public page never imports the SDK or waits for an auth/session lock.
let clientPromise=null;
const signedOutListeners=new Set();
export function onSignedOut(listener){signedOutListeners.add(listener);return()=>signedOutListeners.delete(listener)}
function getClient(){
 if(!clientPromise)clientPromise=import('./vendor/supabase.mjs').then(({createClient})=>{
  const client=createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'av-prod-auth-v1'}});
  client.auth.onAuthStateChange(event=>{
   if(event==='SIGNED_OUT')for(const listener of signedOutListeners)queueMicrotask(listener);
  });
  return client;
 }).catch(error=>{clientPromise=null;throw error});
 return clientPromise;
}
const table=async()=>(await getClient()).from('anime_entries');
const categorySet=new Set(['Watching','Completed','On Hold','Planned','Upcoming']);
const cleanText=(x,len)=>String(x??'').slice(0,len);
function safePoster(v){if(!v)return '';try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}}
function payload(input){
 const {id,title,category,current,total,date,poster,posterFallback,notes,color,episodeInfo}=input;
 if(!categorySet.has(category))throw Error('Invalid watch status');
 if(!String(title||'').trim())throw Error('A title is required');
 if(total&&current!=null&&current>total)throw Error('Current episode cannot exceed total');
 return {id:cleanText(id,100),title:cleanText(title,600).trim(),category,current:current==null?null:Number(current),total:Number(total)||0,date:cleanText(date,10),poster:safePoster(poster),posterFallback:safePoster(posterFallback),notes:cleanText(notes,3000),color:cleanText(color,40),episodeInfo:episodeInfo??null};
}
function check(error){if(error)throw Error(error.message||'Data service unavailable')}
export async function ownerIdentity(){const {data,error}=await (await getClient()).rpc('vault_owner_identity');return !error&&data===true}
export async function ownerVerified(){
 const client=await getClient();
 const {data:s}=await client.auth.getSession();if(!s?.session)return false;
 const {data:identity,error:identityError}=await client.auth.getUser();
 if(identityError||!identity?.user)return false;
 const {data,error}=await client.rpc('vault_owner_verified');
 return !error&&data===true;
}
export async function saveEntry(input,old){
 const body=payload(input);
 if(!old){
  const {data,error}=await (await table()).insert({id:body.id,position:-Date.now(),payload:body}).select('id,position,payload,revision').single();
  check(error);return unpack(data);
 }
 const {data,error}=await (await table()).update({payload:body,revision:old.__revision+1}).eq('id',old.id).eq('revision',old.__revision).select('id,position,payload,revision').maybeSingle();
 check(error);if(!data)throw Error('Entry changed elsewhere or editing access expired. Refresh and try again.');
 return unpack(data);
}
export async function insertEntries(list){
 if(!list.length)return [];
 const now=Date.now(), rows=list.map((a,i)=>({id:a.id,position:-now+i,payload:payload(a)}));
 const {data,error}=await (await table()).insert(rows).select('id,position,payload,revision');
 check(error);return data.map(unpack);
}
export async function deleteEntry(old){
 const {data,error}=await (await table()).delete().eq('id',old.id).eq('revision',old.__revision).select('id').maybeSingle();
 check(error);if(!data)throw Error('Entry changed elsewhere or editing access expired. Refresh and try again.');
}
export async function requireSession(){const {data,error}=await (await getClient()).auth.getSession();check(error);return data.session}
export async function signIn(email,password){const {data,error}=await (await getClient()).auth.signInWithPassword({email,password});check(error);return data.session}
export async function listFactors(){const {data,error}=await (await getClient()).auth.mfa.listFactors();check(error);return data.totp.filter(x=>x.status==='verified')}
export async function enrollFactor(){const {data,error}=await (await getClient()).auth.mfa.enroll({factorType:'totp',friendlyName:'Anime Vault'});check(error);return data}
export async function verifyFactor(factorId,code){const {data,error}=await (await getClient()).auth.mfa.challengeAndVerify({factorId,code});check(error);return data}
export async function signOut(){const {error}=await (await getClient()).auth.signOut({scope:'local'});check(error)}
