// Real remote storage. No production entry is read from or saved to localStorage.
import {config} from './config.mjs';
import {createClient} from './vendor/supabase.mjs';
export const client=createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'av-prod-auth-v1'}});
const table=()=>client.from('anime_entries');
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
function unpack(row){return {...row.payload,id:row.id,__revision:row.revision,__position:row.position}}
function check(error){if(error)throw Error(error.message||'Data service unavailable')}
export async function loadCollection(){
 const rows=[],pageSize=1000;for(let start=0;;start+=pageSize){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let result;
  try{result=await table().select('id,position,payload,revision').order('position',{ascending:true}).order('id',{ascending:true}).range(start,start+pageSize-1).abortSignal(controller.signal)}
  finally{clearTimeout(timer)}
  const {data,error}=result;check(error);rows.push(...data);if(data.length<pageSize)break;
 }
 return rows.map(unpack);
}
export async function ownerIdentity(){const {data,error}=await client.rpc('vault_owner_identity');return !error&&data===true}
export async function ownerVerified(){
 const {data:s}=await client.auth.getSession();if(!s?.session)return false;
 const {data:identity,error:identityError}=await client.auth.getUser();
 if(identityError||!identity?.user)return false;
 const {data,error}=await client.rpc('vault_owner_verified');
 return !error&&data===true;
}
export async function saveEntry(input,old){
 const body=payload(input);
 if(!old){
  const {data,error}=await table().insert({id:body.id,position:-Date.now(),payload:body}).select('id,position,payload,revision').single();
  check(error);return unpack(data);
 }
 const {data,error}=await table().update({payload:body,revision:old.__revision+1}).eq('id',old.id).eq('revision',old.__revision).select('id,position,payload,revision').maybeSingle();
 check(error);if(!data)throw Error('Entry changed elsewhere or editing access expired. Refresh and try again.');
 return unpack(data);
}
export async function insertEntries(list){
 if(!list.length)return [];
 const now=Date.now(), rows=list.map((a,i)=>({id:a.id,position:-now+i,payload:payload(a)}));
 const {data,error}=await table().insert(rows).select('id,position,payload,revision');
 check(error);return data.map(unpack);
}
export async function deleteEntry(old){
 const {data,error}=await table().delete().eq('id',old.id).eq('revision',old.__revision).select('id').maybeSingle();
 check(error);if(!data)throw Error('Entry changed elsewhere or editing access expired. Refresh and try again.');
}
export async function requireSession(){const {data,error}=await client.auth.getSession();check(error);return data.session}
export async function signIn(email,password){const {data,error}=await client.auth.signInWithPassword({email,password});check(error);return data.session}
export async function listFactors(){const {data,error}=await client.auth.mfa.listFactors();check(error);return data.totp.filter(x=>x.status==='verified')}
export async function enrollFactor(){const {data,error}=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'Anime Vault'});check(error);return data}
export async function verifyFactor(factorId,code){const {data,error}=await client.auth.mfa.challengeAndVerify({factorId,code});check(error);return data}
export async function signOut(){const {error}=await client.auth.signOut({scope:'local'});check(error)}
