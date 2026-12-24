// Admin dashboard mounts only after the verified owner gate. Database policies independently enforce write access.
export const ADMIN_STATUSES=['Watching','Completed','On Hold','Planned','Upcoming'];
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
const enc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function adminMetrics(items){
 const counts=Object.fromEntries(ADMIN_STATUSES.map(x=>[x,0]));let noCover=0,unknownEpisodes=0,unscheduled=0;
 for(const a of items){if(Object.hasOwn(counts,a.category))counts[a.category]++;if(!a.poster)noCover++;if(!a.total)unknownEpisodes++;if(a.category==='Upcoming'&&!a.date)unscheduled++}
 return {total:items.length,counts,noCover,unknownEpisodes,unscheduled};
}
export function adminPage(items,{query='',status='All',quality='All',sort='collection',page=1,pageSize=25}={}){
 let rows=items.filter(a=>(status==='All'||a.category===status)&&normalize(a.title).includes(normalize(query))&&
  (quality==='All'||quality==='missing-poster'&&!a.poster||quality==='missing-episodes'&&!a.total||quality==='missing-date'&&a.category==='Upcoming'&&!a.date));
 if(sort==='az')rows=rows.sort((a,b)=>a.title.localeCompare(b.title));
 if(sort==='za')rows=rows.sort((a,b)=>b.title.localeCompare(a.title));
 const size=[25,50,100].includes(Number(pageSize))?Number(pageSize):25,total=rows.length,pages=Math.max(1,Math.ceil(total/size)),actual=Math.max(1,Math.min(pages,Math.floor(Number(page)||1)));
 const start=(actual-1)*size;
 return {rows:rows.slice(start,start+size),total,pages,page:actual,start:total?start+1:0,end:Math.min(total,start+size)};
}
function safeUrl(value,base){if(!value)return '';try{const u=new URL(value,base);return u.protocol==='https:'||u.origin===new URL(base).origin?enc(u.href):''}catch{return ''}}
const statusSlug=s=>s.toLowerCase().replace(/\s+/g,'-');
const COUNT_NAMES={Watching:'Watching',Completed:'Completed','On Hold':'On hold',Planned:'Planned',Upcoming:'Upcoming'};
const formatDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return 'Not scheduled';const d=new Date(v+'T12:00:00');return Number.isNaN(+d)?'Not scheduled':d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})};
export function mountAdmin(root,api,doc=document){
 const q=s=>root.querySelector(s);
 const state={query:'',status:'All',quality:'All',sort:'collection',page:1,pageSize:25};
 const metrics=q('#admin-metrics'),rows=q('#admin-rows'),search=q('#admin-search'),status=q('#admin-status'),quality=q('#admin-quality'),sort=q('#admin-sort'),size=q('#admin-page-size'),prev=q('#admin-prev'),next=q('#admin-next'),pager=q('#admin-page-label'),summary=q('#admin-row-summary');
 function setFilter(statusValue,qualityValue='All'){state.status=statusValue;state.quality=qualityValue;status.value=statusValue;quality.value=qualityValue;state.page=1;render()}
 function render(){
  if(!api.canEdit()){rows.innerHTML='';metrics.innerHTML='';return}
  const items=api.getItems(),m=adminMetrics(items),p=adminPage(items,state);state.page=p.page;
  metrics.innerHTML=[['All',m.total,'All titles'],...ADMIN_STATUSES.map(x=>[x,m.counts[x],COUNT_NAMES[x]])].map(([k,n,label])=>'<button class="admin-metric" data-admin-filter="'+enc(k)+'" data-status="'+enc(statusSlug(k))+'" aria-pressed="'+String(state.status===k&&state.quality==='All')+'"><span>'+enc(label)+'</span><strong>'+n.toLocaleString()+'</strong></button>').join('');
  q('#admin-missing-posters').textContent=m.noCover.toLocaleString();q('#admin-missing-episodes').textContent=m.unknownEpisodes.toLocaleString();q('#admin-unscheduled').textContent=m.unscheduled.toLocaleString();
  summary.textContent=p.total?('Showing '+p.start.toLocaleString()+'–'+p.end.toLocaleString()+' of '+p.total.toLocaleString()+' titles'):'No matching titles';pager.textContent='Page '+p.page+' of '+p.pages;prev.disabled=p.page<=1;next.disabled=p.page>=p.pages;
  rows.innerHTML=p.rows.length?p.rows.map(a=>{
    const u=safeUrl(a.poster,doc.baseURI),fallback=safeUrl(a.posterFallback,doc.baseURI);
    const poster=u?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+u+'"'+(fallback?' data-fallback="'+fallback+'"':'')+' alt="" />':'';
    const options=ADMIN_STATUSES.map(s=>'<option value="'+enc(s)+'"'+(a.category===s?' selected':'')+'>'+enc(COUNT_NAMES[s])+'</option>').join('');
    const progress=a.episodeInfo?.format==='MOVIE'&&a.total===1?'1 film':a.category==='Completed'&&!a.total?'Completed':(a.current==null?'—':a.current)+' / '+(a.total||'—');
    return '<tr><td class="admin-title-cell" data-label="Anime"><div class="admin-poster">'+poster+'<span>AV</span></div><div class="admin-title-copy"><strong>'+enc(a.title)+'</strong><small>'+(a.poster?'Artwork linked':'Poster missing')+'</small></div></td><td data-label="Status"><select class="admin-row-status" data-status="'+enc(statusSlug(a.category))+'" data-admin-status-id="'+enc(a.id)+'" aria-label="Status for '+enc(a.title)+'">'+options+'</select></td><td data-label="Episodes"><div class="admin-progress">'+enc(progress)+'</div><small>'+(!a.total?'Episodes not set':a.episodeInfo?'Matched release'+(a.episodeInfo.year?' · '+enc(a.episodeInfo.year):''):'Recorded progress')+'</small></td><td data-label="Release">'+enc(formatDate(a.date))+'</td><td class="admin-edit-cell" data-label="Actions"><button type="button" class="admin-edit" data-admin-edit="'+enc(a.id)+'" aria-label="Edit '+enc(a.title)+'">Edit</button></td></tr>';
  }).join(''):'<tr class="admin-empty"><td colspan="5"><strong>No titles found</strong><small>Try another search or clear the filters.</small><button class="secondary" data-admin-action="clear">Clear filters</button></td></tr>';
  rows.querySelectorAll('img').forEach(img=>{const fail=()=>{const fallback=img.dataset.fallback;if(fallback&&img.src!==fallback){delete img.dataset.fallback;img.src=fallback}else img.remove()};img.onerror=fail;if(img.complete&&!img.naturalWidth)fail()});
 }
 search.addEventListener('input',()=>{state.query=search.value;state.page=1;render()});
 status.addEventListener('change',()=>{state.status=status.value;state.page=1;render()});
 quality.addEventListener('change',()=>{state.quality=quality.value;state.page=1;render()});
 sort.addEventListener('change',()=>{state.sort=sort.value;state.page=1;render()});
 size.addEventListener('change',()=>{state.pageSize=Number(size.value);state.page=1;render()});
 root.addEventListener('change',e=>{const select=e.target.closest('[data-admin-status-id]');if(!select||!api.canEdit()||!ADMIN_STATUSES.includes(select.value))return;api.setStatus(select.dataset.adminStatusId,select.value)});
 root.addEventListener('click',e=>{
  const button=e.target.closest('[data-admin-action],[data-admin-edit],[data-admin-filter],[data-admin-quality]');if(!button||!api.canEdit())return;
  if(button.dataset.adminEdit){api.edit(button.dataset.adminEdit);return}
  if(button.dataset.adminFilter){setFilter(button.dataset.adminFilter);return}
  if(button.dataset.adminQuality){setFilter(button.dataset.adminQuality==='missing-date'?'Upcoming':'All',button.dataset.adminQuality);return}
  switch(button.dataset.adminAction){
   case 'add':api.add('Planned');break;
   case 'schedule':api.add('Upcoming');break;
   case 'import':api.import();break;
   case 'export':api.export();break;
   case 'prev':state.page--;render();break;
   case 'next':state.page++;render();break;
   case 'clear':search.value='';state.query='';sort.value='collection';state.sort='collection';setFilter('All');break;
  }
 });
 render();return {render};
}
