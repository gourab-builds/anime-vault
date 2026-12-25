// The public Data API exposes this table through anon SELECT grants and RLS.
// No owner session, cookies, or SDK is required to read what guests see.
export function unpack(row){return {...row.payload,id:row.id,__revision:row.revision,__position:row.position}}
export async function fetchPublicCollection(config,fetcher=globalThis.fetch){
 const rows=[],pageSize=1000;
 for(let start=0;;start+=pageSize){
  const endpoint=new URL('/rest/v1/anime_entries',config.url);
  endpoint.search=new URLSearchParams({select:'id,position,payload,revision',order:'position.asc,id.asc',offset:String(start),limit:String(pageSize)});
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetcher(endpoint,{method:'GET',headers:{apikey:config.key,Accept:'application/json'},credentials:'omit',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('Data service unavailable ('+response.status+')');
   const data=await response.json();
   if(!Array.isArray(data))throw Error('Invalid collection response');
   rows.push(...data);
   if(data.length<pageSize)break;
  }finally{clearTimeout(timer)}
 }
 return rows.map(unpack);
}
