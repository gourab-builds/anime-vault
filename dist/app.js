import * as ownerAuth from './owner-auth.mjs';
import {excludeOwnerAnalytics,takePendingOwnerAction} from './analytics.mjs';
import {calendarFocusTarget} from './calendar-focus.mjs';
const authApi=ownerAuth.api;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icons={grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',pause:'<circle cx="12" cy="12" r="9"/><path d="M10 8v8m4-8v8"/>',bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',wheel:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M6 6l12 12M18 6 6 18"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7"/>',shield:'<path d="M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6z"/><path d="m8 12 3 3 5-6"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
const icon=n=>'<span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg></span>';
$$('[data-icon]').forEach(e=>e.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[e.dataset.icon]+'</svg>');
const categories=['Watching','Completed','On Hold','Planned','Upcoming'], names=['Watching','Completed','On hold','Planned','Upcoming'], catIcon=['play','check','pause','bookmark','calendar'], colors=['#66d8ec','#68ddad','#ffd081','#bba0ff','#f4a4dd'], palettes=['#5c477e','#246783','#9e3d61','#425d99','#a66b39','#574879','#52817b','#a3577d','#7e5364','#384e91'];
const dateOffset=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let items=[],apiReady=false,mutationPending=false,collectionFailed=false;
const episodeText=a=>a.category==='Completed'&&!a.total?'Completed':a.episodeInfo?.format==='MOVIE'&&a.total===1?(a.category==='Completed'?'Film · watched':'1 film'):a.total&&a.current!=null?'EP '+a.current+' / '+a.total:a.total?'Episodes: '+a.total:a.current>0?'EP '+a.current:'Episode count not set';
const releaseScope=a=>a.episodeInfo&&a.total===a.episodeInfo.count?a.episodeInfo:null;
const completion=a=>a.category==='Completed'?100:a.total&&a.current!=null?Math.min(100,Math.round(a.current/a.total*100)):0;
const imageAttrs=a=>'loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+safeImage(a.poster)+'"'+(a.posterFallback?' data-fallback="'+safeImage(a.posterFallback)+'"':'');
let owner=false,category='All',query='',sort='recent',calVisible=false,calMonth=new Date(),selectedDay=dateOffset(0),modalType='',wheelAngle=0,spinning=false,importRows=[],lookupTimer,lookupAbort,toastTimer;
let adminOpen=false,adminController=null,adminLoad=null;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeCardColor=s=>/^#[0-9a-f]{6}$/i.test(String(s??''))?String(s):'#543888';
const safeImage=s=>{try{let u=new URL(s,location.href);return (u.protocol==='https:'||u.origin===location.origin)?escape(u.href):''}catch{return''}};
async function mutate(task,message){if(!owner||(adminOpen&&!canAdmin())||!apiReady||mutationPending){notification('Editing is locked or another save is in progress');return false;}mutationPending=true;try{await task();render();notification(message);return true}catch(e){notification('Save failed: '+(e.message||'Try again'));render();return false}finally{mutationPending=false}}
async function storeEntry(next,existing){const result=await authApi.saveEntry(next,existing);if(existing)items=items.map(a=>a.id===existing.id?result:a);else items.unshift(result)}

const notification=t=>{const toast=$('#toast');toast.textContent=t;toast.setAttribute?.('data-tone',/cannot|unavailable|only|error|enter at least|invalid|failed/i.test(t)?'warning':'success');$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3000)};
const count=c=>c==='All'?items.length:items.filter(x=>x.category===c).length;
const color=c=>colors[categories.indexOf(c)]||'#bba0ff';
let collectionView='carousel'; // Every new page load opens in Spotlight Carousel.
function setCollectionView(view){
 collectionView=['grid','list','carousel'].includes(view)?view:'grid';
 const cards=$('#cards'),carousel=collectionView==='carousel';
 cards.classList.toggle('list-view',collectionView==='list');cards.classList.toggle('carousel-view',carousel);
 for(const mode of ['grid','list','carousel'])$('#'+mode+'-view').setAttribute?.('aria-pressed',String(mode===collectionView));
 $('#carousel-controls').hidden=!carousel;cards.setAttribute?.('tabindex',carousel?'0':'-1');
 cards.setAttribute?.('aria-label',carousel?'Horizontal anime card carousel':'Anime collection');
}
function syncTabIndicator(){const tabs=$('#tabs'),key=tabs.querySelector?.('.tab.active');if(!key||!tabs.style.setProperty)return;tabs.style.setProperty('--tab-x',key.offsetLeft+'px');tabs.style.setProperty('--tab-w',key.offsetWidth+'px');tabs.classList.add('tab-ready');if(key.offsetLeft<tabs.scrollLeft||key.offsetLeft+key.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollTo({left:Math.max(0,key.offsetLeft-(tabs.clientWidth-key.offsetWidth)/2),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
function renderTabs(){const tabs=$('#tabs'),existing=tabs.querySelectorAll?.('.tab');if(!existing||existing.length!==6){tabs.innerHTML=['All',...categories].map(c=>'<button data-cat="'+c+'" class="tab '+(category===c?'active':'')+'" aria-pressed="'+(category===c)+'" tabindex="'+(category===c?'0':'-1')+'">'+(c==='All'?'All anime':c)+'<small>'+count(c)+'</small></button>').join('')}else for(const b of existing){const active=b.dataset.cat===category;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));b.tabIndex=active?0:-1;b.querySelector('small').textContent=count(b.dataset.cat)}syncTabIndicator()}

// The 707-title collection is below the hero. Build it when the viewport
// approaches it, rather than making the first paint compete with hundreds of
// cards. Interacting with filters or layouts always materializes immediately.
let pendingCards=null,libraryObserver=null;
function cancelPendingCards(){libraryObserver?.disconnect();libraryObserver=null;pendingCards=null}
function finishPendingCards(){if(!pendingCards)return;const list=pendingCards;cancelPendingCards();renderCards(list)}
function deferInitialCards(list){
 const grid=$('#cards');
 pendingCards=list;
 grid.setAttribute('aria-busy','true');
 grid.innerHTML='<div class="library-loading" role="status"><span class="library-loading-dot" aria-hidden="true"></span> Preparing your collection…</div>';
 setCollectionView(collectionView);
 const observe=()=>{
  if(!pendingCards)return;
  libraryObserver=new window.IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))finishPendingCards()},{rootMargin:'180px 0px'});
  libraryObserver.observe(grid);
 };
 if(document.documentElement.dataset.vaultLoading==='true')document.addEventListener('vault:revealed',observe,{once:true});
 else observe();
}
function render(deferOnStartup=false,filterOnly=false){
 if(!apiReady&&!collectionFailed){$('#list-count').textContent='Loading the collection…';return;}
 if(adminOpen){renderAdmin();return}
 cancelPendingCards();
document.body.classList.toggle('owner',owner);$('#mode-label').textContent=owner?'Owner unlocked':'Guest access';$('#mode-note').textContent=owner?'Cloud editing enabled':'Collection read-only';$('#auth-label').textContent=owner?'Owner settings':'Owner access';$('#crumb').textContent=category==='All'?'Overview':category;
const nav=$('#nav'),navButtons=[...nav.querySelectorAll('.navbutton[data-cat]')];
if(navButtons.length!==6)nav.innerHTML=['All',...categories].map((c,i)=>'<button class="navbutton '+(category===c?'active':'')+'" data-cat="'+c+'" tabindex="'+(category===c?'0':'-1')+'" aria-label="'+(i?names[i-1]:'Overview')+' ('+count(c)+')" data-tip="'+(i?names[i-1]:'Overview')+' · '+count(c)+'" '+(category===c?'aria-current="page"':'')+'>'+icon(i?catIcon[i-1]:'grid')+'<span class="nav-label">'+(i?names[i-1]:'Overview')+'</span><span class="count">'+count(c)+'</span></button>').join('');
else for(const [i,b] of navButtons.entries()){const c=b.dataset.cat,active=category===c,label=i?names[i-1]:'Overview',n=count(c);b.classList.toggle('active',active);b.tabIndex=active?0:-1;b.setAttribute('aria-label',label+' ('+n+')');b.dataset.tip=label+' · '+n;b.querySelector('.count').textContent=n;if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
if(!filterOnly){$('#stats').removeAttribute('aria-busy');$('#stats').innerHTML=categories.map((c,i)=>'<button class="stat" data-cat="'+c+'"><span class="stat-top" style="color:'+colors[i]+'">'+icon(catIcon[i])+names[i]+'</span><b>'+count(c)+'</b><small>'+['In progress','Finished stories','Paused for now','In your queue','On the calendar'][i]+'</small></button>').join('');
const completed=items.filter(a=>a.category==='Completed');const heroCount=$('#hero-watch-count');if(heroCount){heroCount.removeAttribute('aria-busy');heroCount.setAttribute('aria-label',completed.length+' total anime watched');heroCount.setAttribute('data-count',String(completed.length));if(!heroCount.getAttribute?.('data-counter-ready'))$('#hero-watch-value').textContent=String(completed.length)}$('#gallery-promo-count').textContent=completed.length+' completed '+(completed.length===1?'anime':'anime');$('#gallery-promo-art').innerHTML=completed.filter(a=>a.poster).slice(0,5).map(a=>'<img width="200" height="300" '+imageAttrs(a)+' alt="" />').join('');
}
renderTabs();
$('#list-title').textContent=category==='All'?'All anime':category==='Planned'?'Planned to watch':category;let list=items.filter(x=>(category==='All'||x.category===category)&&x.title.toLowerCase().includes(query.toLowerCase().trim()));
if(sort==='az')list.sort((a,b)=>a.title.localeCompare(b.title));$('#list-count').textContent=list.length+' '+(list.length===1?'title':'titles')+(query?' matching your search':' in this view');
renderCalendar();
const lazy=deferOnStartup&&typeof window!=='undefined'&&typeof window.IntersectionObserver==='function'&&$('#cards').getBoundingClientRect().top>window.innerHeight;
if(lazy){deferInitialCards(list);return}
renderCards(list);
}
// Keep native horizontal scrolling and the complete logical catalog on
// every viewport, but materialize only nearby card content.
let currentCardItems=[],virtualCards=false,virtualItemById=new Map(),hydratedCards=new Set();
function shouldVirtualizeCards(list){return collectionView==='carousel'&&list.length>80}
function cardMarkup(a,i){return '<article class="anime-card" style="--card-a:'+safeCardColor(a.color)+';animation-delay:'+Math.min(i*24,150)+'ms"><button type="button" class="poster" data-action="details" data-id="'+escape(a.id)+'" aria-label="Open details for '+escape(a.title)+'">'+(a.poster?'<img '+imageAttrs(a)+' alt="'+escape(a.title)+' cover" data-poster-id="'+escape(a.id)+'">':'')+'<span class="poster-title">'+escape(a.title)+'</span><span class="status" data-status="'+escape(a.category)+'" style="color:'+color(a.category)+'">'+escape(a.category)+'</span><span class="poster-preview" aria-hidden="true"><strong>'+escape(a.title)+'</strong><span>'+escape(a.category)+' · '+(a.date?formatDate(a.date):a.category==='Completed'&&!a.total?'Finished title':episodeText(a))+'</span><span class="preview-hint">View anime details</span></span></button><div class="card-info"><h3 title="'+escape(a.title)+'">'+escape(a.title)+'</h3><div class="card-meta"><span>'+(a.category==='Upcoming'&&a.date?formatDate(a.date):episodeText(a))+'</span><span>'+ (a.category==='Completed'||a.total?completion(a)+'%':'')+'</span></div><div class="progresstrack" role="progressbar" aria-label="Episode completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+completion(a)+'"><div class="progressfill" style="width:'+completion(a)+'%"></div></div><div class="card-actions"><button data-action="details" data-id="'+escape(a.id)+'">Details</button>'+(owner?'<button data-action="edit" data-id="'+escape(a.id)+'">Edit</button><button class="increment" data-action="increment" data-id="'+escape(a.id)+'" '+(a.category==='Completed'||(a.total&&a.current>=a.total)?'disabled':'')+'>+1 EP</button>':'')+'</div></div></article>'}
function bindPosterImage(img){
 const poster=img.closest('.poster');const done=()=>poster?.classList.remove('poster-loading');
 const fail=()=>{const fallback=img.dataset.fallback;if(fallback&&img.src!==fallback){delete img.dataset.fallback;img.src=fallback;return}done();img.remove()};
 img.onload=done;img.onerror=fail;if(img.complete){done();if(!img.naturalWidth)fail()}else poster?.classList.add('poster-loading')
}
function virtualSlot(a){
 return '<article class="anime-card virtual-slot" data-card-id="'+escape(a.id)+'" data-card-title="'+escape(a.title)+'" data-action="details" data-id="'+escape(a.id)+'" aria-hidden="true" style="--card-a:'+safeCardColor(a.color)+'"></article>'
}
function hydrateVirtualCard(card){
 if(card.dataset.hydrated==='true'){hydratedCards.add(card);return}
 const item=virtualItemById.get(card.dataset.cardId);if(!item)return;
 const markup=cardMarkup(item,0);
 card.innerHTML=markup.slice(markup.indexOf('>')+1,-10);
 card.dataset.hydrated='true';card.removeAttribute('data-action');card.removeAttribute('data-id');
 if(card.dataset.loopCopy){for(const el of card.querySelectorAll('button,a,input,select,[tabindex]'))el.tabIndex=-1}
 else card.removeAttribute('aria-hidden');
 for(const img of card.querySelectorAll('img[data-poster-id]'))bindPosterImage(img);
 hydratedCards.add(card);
}
function emptyVirtualCard(card){
 card.innerHTML='';delete card.dataset.hydrated;card.setAttribute('aria-hidden','true');
 card.dataset.action='details';card.dataset.id=card.dataset.cardId;hydratedCards.delete(card)
}
document.addEventListener('vault:carousel-band',e=>{
 if(!virtualCards)return;
 const {visible,retain}=e.detail;
 for(const card of visible)hydrateVirtualCard(card);
 for(const card of [...hydratedCards]){
  if(!card.isConnected){hydratedCards.delete(card);continue}
  if(!retain.has(card)&&!card.contains(document.activeElement))emptyVirtualCard(card)
 }
});
function renderCards(list){
 currentCardItems=list;virtualCards=shouldVirtualizeCards(list);virtualItemById=new Map();hydratedCards.clear();
 const grid=$('#cards');grid.classList.toggle('carousel-virtual',virtualCards);
 if(virtualCards)virtualItemById=new Map(list.map(a=>[a.id,a]));
 grid.innerHTML=list.length?(virtualCards?list.map(virtualSlot):list.map(cardMarkup)).join(''):'<div class="empty"><h3>No anime matches your search</h3><p>Try another title or choose a different category.</p><button class="secondary" data-action="reset-search">Clear filters</button></div>';
 if(!virtualCards)$$('img[data-poster-id]').forEach(bindPosterImage);
 $$('#gallery-promo-art img').forEach(bindPosterImage);
 setCollectionView(collectionView);grid.removeAttribute?.('aria-busy');
}
function selectCollectionView(view){
 const previousVirtual=virtualCards;setCollectionView(view);
 if(pendingCards){finishPendingCards();return}
 if(previousVirtual!==shouldVirtualizeCards(currentCardItems))renderCards(currentCardItems);
}
function formatDate(v){return new Date(v+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}
function renderCalendar(){$('#calendar-area').toggleAttribute('data-upcoming',category==='Upcoming');const show=calVisible||category==='Upcoming';if(!show){$('#calendar-area').innerHTML='';return}const y=calMonth.getFullYear(),m=calMonth.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),dayKey=d=>[y,String(m+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-'),events=items.filter(x=>x.category==='Upcoming'&&x.date===selectedDay);
$('#calendar-area').innerHTML='<section class="calendar" id="calendar"><div><div class="cal-head"><h3>'+calMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'})+'</h3><div><button data-action="prev-month" aria-label="Previous month">‹</button> <button data-action="next-month" aria-label="Next month">›</button></div></div><div class="calendar-grid">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<span class="weekday">'+d+'</span>').join('')+'<span></span>'.repeat(first)+Array.from({length:days},(_,i)=>{const d=i+1,k=dayKey(d),has=items.some(x=>x.category==='Upcoming'&&x.date===k);return '<button class="day '+(k===dateOffset(0)?'today ':'')+(k===selectedDay?'selected':'')+'" data-day="'+k+'" aria-label="'+escape(formatDate(k))+(has?', release scheduled':'')+'" aria-pressed="'+(k===selectedDay)+'">'+d+(has?'<i></i>':'')+'</button>'}).join('')+'</div></div><div class="cal-events"><div class="eyebrow">RELEASE CALENDAR</div><h3>'+formatDate(selectedDay)+'</h3><p>Dates are added manually by the vault owner.</p>'+(events.length?events.map(a=>'<div class="event"><b>'+escape(a.title)+'</b><small>Upcoming</small></div>').join(''):'<p>No releases scheduled on this day.</p>')+'</div></section>'}
let sidebarCollapsed=false;try{sidebarCollapsed=localStorage.getItem('av-sidebar-collapsed')==='1'}catch{}
function syncSidebar(){const app=$('.app');app.classList.toggle('rail-collapsed',sidebarCollapsed);const toggle=$('.rail-toggle');toggle.setAttribute?.('aria-expanded',String(!sidebarCollapsed));toggle.setAttribute?.('aria-label',sidebarCollapsed?'Expand sidebar':'Collapse sidebar');toggle.title=sidebarCollapsed?'Expand sidebar':'Collapse sidebar'}
let railRun=0,railTimer=0,railEnd=null;
function animateSidebar(){
 const app=$('.app'),run=++railRun;
 clearTimeout(railTimer);if(railEnd)app.removeEventListener('transitionend',railEnd);
 function done(){
   if(run!==railRun)return;
   clearTimeout(railTimer);if(railEnd)app.removeEventListener('transitionend',railEnd);railEnd=null;
   document.body.classList.remove('rail-shifting');document.dispatchEvent(new CustomEvent('vault:rail-settled'));
 }
 if(typeof window==='undefined'||matchMedia('(prefers-reduced-motion: reduce), (max-width:760px)').matches){syncSidebar();done();return}
 const starting=!document.body.classList.contains('rail-shifting');
 document.body.classList.add('rail-shifting');
 if(starting)document.dispatchEvent(new CustomEvent('vault:rail-start'));
 // Animate the real grid track. Reversing mid-flight starts at its current
 // interpolated width, rather than replacing the live page with snapshots.
 railEnd=e=>{if(e.target===app&&e.propertyName==='grid-template-columns')done()};
 app.addEventListener('transitionend',railEnd);
 syncSidebar();railTimer=setTimeout(done,340);
}

function setMenu(open){$('#sidebar').classList.toggle('open',open);$('.mobile-scrim').hidden=!open;$('.mobile-menu').setAttribute?.('aria-expanded',String(open))}
let galleryLoad=null,galleryRequest=0;
function openGallery(initialMode='sphere'){if(!apiReady){notification('Collection is loading. Please try again shortly.');return;}setMenu(false);if(typeof CustomEvent!=='function')return;const detail=items.filter(a=>a.category==='Completed').map(a=>({id:a.id,title:a.title,category:a.category,poster:a.poster||'',current:a.current,total:a.total,posterFallback:a.posterFallback||'',episodeInfo:releaseScope(a),notes:a.notes||''}));
 // Delay the full 3D renderer, shader initialization and poster cache until requested.
 const request=++galleryRequest,mode=initialMode==='helix'?'helix':'sphere';
 galleryLoad??=import('./gallery.mjs');galleryLoad.then(()=>{if(request===galleryRequest)document.dispatchEvent(new CustomEvent('vault:gallery-open',{detail:{items:detail,mode}}))}).catch(()=>{galleryLoad=null;notification('Gallery could not load. Please try again.')});
}
document.addEventListener('vault:gallery-request',openGallery);
let categoryAppearance=null,upcomingFocusFrame=0,upcomingScrollUntil=0;
function focusUpcomingCalendar(){
 if(category!=='Upcoming')return;
 const calendar=$('#calendar'),tabs=$('#tabs'),bar=$('.topbar');if(!calendar||!tabs)return;
 const y=window.scrollY,cr=calendar.getBoundingClientRect(),tr=tabs.getBoundingClientRect();
 const topInset=bar?bar.getBoundingClientRect().height+Math.max(0,parseFloat(getComputedStyle(bar).top)||0)+12:12;
 const target=calendarFocusTarget({calendarTop:cr.top+y,calendarBottom:cr.bottom+y,filtersBottom:tr.bottom+y,viewportHeight:window.innerHeight,topInset,maxScroll:Math.max(0,document.documentElement.scrollHeight-window.innerHeight)});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 upcomingScrollUntil=reduced?0:performance.now()+1000;
 window.scrollTo({top:target,behavior:reduced?'instant':'smooth'});
}
function changeCat(c,fromTabs=false){
 if(upcomingFocusFrame){cancelAnimationFrame(upcomingFocusFrame);upcomingFocusFrame=0}
 // Cancel an in-flight calendar scroll if the user quickly switches away.
 if(c!=='Upcoming'&&performance.now()<upcomingScrollUntil){window.scrollTo({top:window.scrollY,behavior:'instant'});upcomingScrollUntil=0}
 const tabs=$('#tabs'),before=tabs.getBoundingClientRect(),anchor=fromTabs||(before.bottom>0&&before.top<window.innerHeight);
 category=c;calVisible=false;setMenu(false);render(false,true);
 // Upcoming is the sole intentional calendar-focus exception. All other
 // filters retain their current viewport position when the library is visible.
 if(c==='Upcoming'){upcomingFocusFrame=requestAnimationFrame(()=>{upcomingFocusFrame=0;focusUpcomingCalendar()})}
 else if(anchor){const shift=tabs.getBoundingClientRect().top-before.top;if(Math.abs(shift)>1)window.scrollBy({top:shift,behavior:'instant'})}
 else if(c!=='All')$('.collection').scrollIntoView({behavior:'smooth',block:'start'});
 // A new filter fades in once; never translate, scale or reanimate the
 // surrounding overview, poster wall, or selection rail.
 categoryAppearance?.cancel();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)categoryAppearance=$('#cards').animate?.([{opacity:.82},{opacity:1}],{duration:150,easing:'ease-out'});
}
function openModal(type,html){setMenu(false);modalType=type;$('#dialog').setAttribute?.('data-dialog',type);$('#dialog').innerHTML='<button class="close" data-action="close" aria-label="Close">×</button>'+html;$('#modal').hidden=false;document.body.style.overflow='hidden';setTimeout(()=>{if(modalType===type)(type==='command'?$('#command-query'):$('#dialog button.close'))?.focus()},20)}
function closeModal(){authRun++;if(spinning){spinning=false;spinSession++}$('#modal').hidden=true;document.body.style.overflow=adminOpen?'hidden':'';modalType='';lookupAbort?.abort();clearTimeout(lookupTimer)}
function commandEntries(q){q=q.trim().toLowerCase();const quick=[{label:'Release calendar',hint:'Upcoming releases',action:'calendar',icon:'calendar'},{label:'Decision wheel',hint:'Create a temporary wheel',action:'wheel',icon:'wheel'},{label:'Infinite gallery',hint:'Explore completed anime',action:'gallery',icon:'grid'},...['All',...categories].map((c,i)=>({label:c==='All'?'All anime':c,hint:'Open category',cat:c,icon:i?catIcon[i-1]:'grid'}))];if(owner)quick.push({label:'Add anime',hint:'Owner action',action:'add',icon:'plus'},{label:'Bulk import',hint:'Owner action',action:'import',icon:'upload'});const titles=items.filter(a=>!q||a.title.toLowerCase().includes(q)).slice(0,10).map(a=>({label:a.title,hint:a.category,action:'details',id:a.id,icon:'play'}));return {titles:q?titles:titles.slice(0,4),quick:quick.filter(a=>!q||a.label.toLowerCase().includes(q)).slice(0,10)}}
function renderCommand(q){const {titles,quick}=commandEntries(q);const row=a=>'<button class="command-row" '+(a.cat?'data-cat="'+escape(a.cat)+'"':'data-action="'+escape(a.action)+'"')+(a.id?' data-id="'+escape(a.id)+'"':'')+'>'+icon(a.icon)+'<span><b>'+escape(a.label)+'</b><small>'+escape(a.hint)+'</small></span><span class="command-enter">↵</span></button>';$('#command-results').innerHTML=(titles.length?'<p class="command-section">ANIME</p>'+titles.map(row).join(''):'')+(quick.length?'<p class="command-section">QUICK NAVIGATION</p>'+quick.map(row).join(''):'')+(!titles.length&&!quick.length?'<p class="command-empty">No matching titles or actions.</p>':'')}
function commandPalette(){if(spinning)return;openModal('command','<h2>Find anything in your vault</h2><div class="command-search">'+icon('search')+'<input id="command-query" type="text" autocomplete="off" placeholder="Search titles or go to a section…" aria-label="Search vault" /></div><div id="command-results" class="command-results" aria-label="Search results"></div><div class="command-footer"><span>↑ ↓ Navigate</span><span>↵ Open</span><span>Esc Close</span></div>');renderCommand('');$('#command-query').addEventListener('input',e=>renderCommand(e.target.value))}
let adminVerifiedUntil=0,authRun=0,authBusy=false;
function auth(){if(excludeOwnerAnalytics('auth'))return;openModal('auth','<h2>Owner workspace</h2><p>Secure access for the vault owner. Visitors can explore the collection and use the decision wheel.</p><div class="auth-option"><h3>Administration</h3><p>Manage the entire collection, artwork and release calendar. Protected by authenticator verification.</p><button class="primary" data-action="admin-open">'+icon('shield')+'Open admin dashboard</button></div>'+(owner?'<div class="auth-option"><h3>Editing unlocked</h3><p>Lock editing without signing out of this trusted device.</p><button class="secondary" data-action="guest">Lock editing</button></div>':'<div class="auth-option"><h3>Quick inline editing</h3><p>Unlock on your verified device using your PIN. Your account and MFA protect the database.</p><button class="secondary" data-action="owner">Unlock inline editing</button></div>')+'<div class="dialog-actions"><button class="secondary" data-action="owner-signout">Sign out</button><button class="secondary" data-action="owner-reset-pin">Reset device PIN</button><button class="secondary" data-action="close">Close</button></div>')}
function authForm(title,message,fields,button,handler){
 openModal('owner-login','<h2>'+escape(title)+'</h2><p>'+escape(message)+'</p><form id="owner-auth-form" class="owner-auth-form">'+fields+'<p class="auth-error" role="alert" id="owner-auth-error"></p><div class="dialog-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button type="submit" class="primary">'+escape(button)+'</button></div></form>');
 const form=$('#owner-auth-form');
 form.onsubmit=async e=>{e.preventDefault();if(authBusy)return;authBusy=true;const run=authRun;form.classList.add('auth-pending');try{await handler(Object.fromEntries(new FormData(form)),run)}catch(err){if(run===authRun&&$('#owner-auth-error'))$('#owner-auth-error').textContent=String(err.message||'Verification failed').slice(0,250)}finally{authBusy=false;form.classList.remove('auth-pending')}};
}
const input=(name,label,attrs)=>'<label>'+escape(label)+'<input name="'+name+'" '+attrs+' required></label>';
function showLogin(mode){
 authForm('Owner sign-in','Enter your Anime Vault account. Only the owner can continue.',input('email','Email','type="email" autocomplete="username"')+input('password','Password','type="password" autocomplete="current-password"'),'Sign in',async(f,run)=>{await authApi.signIn(f.email.trim(),f.password);if(run!==authRun)return;await startOwnerVerification(mode,true,run)});
}
function showPin(mode,session,create=false){
 authForm(create?'Create your quick PIN':'Unlock inline editing',create?'Choose a private PIN for this trusted browser. Your verified account and 2FA remain required.':'Use the local PIN for this authenticated device.',input('pin','PIN','type="password" minlength="6" maxlength="12" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,12}"')+(create?input('confirm','Confirm PIN','type="password" minlength="6" maxlength="12" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,12}"'):''),create?'Set PIN and unlock':'Unlock',async(f,run)=>{
  if(!(await authApi.ownerVerified()))throw Error('Your verified session has expired. Sign in again.');
  if(create){if(f.pin!==f.confirm)throw Error('PINs do not match.');await ownerAuth.makePin(session.user.id,f.pin)}
  else await ownerAuth.unlockPin(session.user.id,f.pin);
  if(run===authRun)finishOwner(mode);
 });
}
async function showTotp(mode,session,run){
 const factors=await authApi.listFactors();if(run!==authRun)return;
 let id=factors[0]?.id,extra='';
 if(!id){
  // The authenticator QR is returned directly by Supabase for this just-created factor.
  const enrolled=await authApi.enrollFactor();if(run!==authRun)return;id=enrolled.id;
  const qr=String(enrolled.totp?.qr_code||'');
  if(qr.startsWith('data:image/svg+xml'))extra='<img class="auth-qr" alt="Scan this QR code in your authenticator app" src="'+escape(qr)+'">';
  extra+='<p class="auth-hint">Add the account to an authenticator app, then enter its six-digit code.</p>';
 }
 authForm('Authenticator verification',factors.length?'Enter your current six-digit authenticator code.':'Set up two-factor authentication for your owner account.',extra+input('code','Authenticator code','type="text" inputmode="numeric" maxlength="6" minlength="6" pattern="[0-9]{6}" autocomplete="one-time-code"'),'Verify',async(f,active)=>{
  await authApi.verifyFactor(id,f.code);
  if(active!==authRun)return;
  if(!(await authApi.ownerVerified())){await authApi.signOut();throw Error('This account is not authorized to administer the vault.')}
  const current=await authApi.requireSession();
  if(mode==='admin'){adminVerifiedUntil=Date.now()+15*60*1000;finishOwner(mode)}
  else if(ownerAuth.hasPin(current.user.id))showPin(mode,current);
  else showPin(mode,current,true);
 });
}
async function startOwnerVerification(mode,force=false,run=authRun){
 try{
  const session=await authApi.requireSession();if(run!==authRun)return;
  if(!session){showLogin(mode);return;}
  if(!(await authApi.ownerIdentity())){await authApi.signOut();throw Error('This account is not authorized to administer the vault.')}
  const verified=await authApi.ownerVerified();if(run!==authRun)return;
  if(verified&&!force&&mode==='admin'&&adminVerifiedUntil>Date.now()){finishOwner(mode);return;}
  if(verified&&!force&&mode==='inline'&&ownerAuth.hasPin(session.user.id)){showPin(mode,session);return;}
  await showTotp(mode,session,run);
 }catch(err){if(run!==authRun)return;openModal('owner-login','<h2>Owner access</h2><p>'+escape(String(err.message||'Sign-in unavailable'))+'</p><button class="primary" data-action="owner-signout">Sign out and retry</button><button class="secondary" data-action="close">Close</button>')}
}
function requestOwner(mode){if(excludeOwnerAnalytics(mode==='admin'?'verify-admin':'verify-inline'))return;if(!apiReady){notification('Collection service unavailable. Reload before signing in.');return;}authRun++;startOwnerVerification(mode,false,authRun)}
function finishOwner(mode){owner=true;closeModal();if(mode==='admin'){adminVerifiedUntil=Date.now()+15*60*1000;const deadline=adminVerifiedUntil;setTimeout(()=>{if(adminOpen&&adminVerifiedUntil===deadline){owner=false;closeModal();renderAdmin();notification('Dashboard locked. Verify again to continue.')}},15*60*1000+50);renderAdmin()}else render();notification(mode==='admin'?'Administration unlocked':'Inline editing unlocked')}
function lockOwner(){authRun++;owner=false;adminVerifiedUntil=0;closeModal();if(adminOpen)leaveAdmin(false);else render();notification('Editing locked · read-only mode')}
async function logoutOwner(){authRun++;owner=false;adminVerifiedUntil=0;try{await authApi.signOut()}catch(err){notification('Sign-out failed: '+err.message)}closeModal();if(adminOpen)leaveAdmin(false);else render();notification('Signed out · read-only mode')}

function canAdmin(){return owner&&adminOpen&&adminVerifiedUntil>Date.now()}
async function adminSetStatus(id,next){
 if(!canAdmin()||!categories.includes(next))return false;
 const a=items.find(x=>x.id===id);if(!a||a.category===next)return false;
 const value={...a,category:next};
 return mutate(()=>storeEntry(value,a),'Status updated');
}
function adminExport(){
 if(!canAdmin())return;
 const data={format:'anime-vault-collection',version:1,exportedAt:new Date().toISOString(),items};
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='Anime-Vault-Collection-'+dateOffset(0)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderAdmin(){
 if(!adminOpen)return;
 const enabled=canAdmin();$('#admin-gate').hidden=enabled;$('#admin-workspace').hidden=!enabled;$('#admin-signout').hidden=!enabled;
 if(!canAdmin()){adminController?.render();return}
 if(adminController){$('#admin-loading').hidden=true;$('#admin-content').hidden=false;adminController.render();return}
 $('#admin-content').hidden=true;$('#admin-loading').hidden=false;
 if(adminLoad)return;
 $('#admin-loading').textContent='Preparing your workspace…';
 adminLoad=import('./admin.mjs').then(({mountAdmin})=>{
  adminLoad=null;if(!canAdmin())return;
  adminController=mountAdmin($('#admin-content'),{canEdit:canAdmin,getItems:()=>items,setStatus:adminSetStatus,edit,add:category=>edit(undefined,category),import:importer,export:adminExport});
  $('#admin-loading').hidden=true;$('#admin-content').hidden=false;
 }).catch(()=>{adminLoad=null;if(canAdmin()){$('#admin-loading').innerHTML='The workspace could not load. <button class="secondary" data-action="admin-retry">Retry</button>'}});
}
function openAdmin(push=true){
 if(excludeOwnerAnalytics('admin'))return;
 if(adminOpen){renderAdmin();return}
 if(modalType)closeModal();
 cancelPendingCards();adminOpen=true;owner=false;
 $('#admin-page').hidden=false;$('.app').setAttribute?.('inert','');
 document.body.classList.toggle('admin-active',true);document.body.style.overflow='hidden';
 if(push&&typeof history!=='undefined'&&location.hash!=='#admin')history.pushState({animeVaultAdmin:true},'','#admin');
 renderAdmin();
 if(typeof window!=='undefined')$('#admin-page').scrollTop=0;
}
function leaveAdmin(signout=false,routeChange=false){
 if(!adminOpen)return;
 if(modalType)closeModal();
 owner=false;
 adminOpen=false;adminController?.render();
 $('#admin-page').hidden=true;document.body.classList.toggle('admin-active',false);
 if(!document.body.classList.contains?.('gallery-active')){$('.app').removeAttribute?.('inert');document.body.style.overflow=''}
 if(!routeChange&&typeof history!=='undefined'&&location.hash==='#admin')history.replaceState(null,'',location.pathname+location.search);
 render(true);
}
function adminRoute(){if(location.hash==='#admin')openAdmin(false);else if(adminOpen)leaveAdmin(false,true)}
const categoryOptions=c=>categories.map(x=>'<option '+(c===x?'selected':'')+'>'+x+'</option>').join('');
function edit(id,defaultCategory='Planned'){if(!owner||(adminOpen&&!canAdmin()))return;const a=items.find(x=>x.id===id)||{id:'',title:'',category:categories.includes(defaultCategory)?defaultCategory:'Planned',current:0,total:0,date:'',poster:'',notes:''};openModal('edit','<h2>'+(id?'Edit anime':'Add anime')+'</h2><p>Search Jikan for anime metadata, or enter details manually.</p><form id="anime-form"><input type="hidden" name="id" value="'+escape(a.id)+'"><div class="form-grid"><label class="full">Title<input name="title" type="text" required maxlength="240" value="'+escape(a.title)+'" id="anime-title" placeholder="Search a title..."><div class="suggestions" id="suggestions" aria-live="polite"></div></label><label>Category<select name="category">'+categoryOptions(a.category)+'</select></label><label>Current episode<input type="number" min="0" max="10000" name="current" value="'+(a.current??'')+'"></label><label>Total episodes<input type="number" min="0" max="10000" name="total" value="'+a.total+'"></label><label class="full">Release date<input type="date" name="date" value="'+escape(a.date)+'"></label><label class="full">Poster URL<input type="text" name="poster" value="'+escape(a.poster)+'" placeholder="https://…"></label><label class="full">Notes<textarea name="notes" rows="2" maxlength="1200">'+escape(a.notes)+'</textarea></label></div><div class="dialog-actions">'+(id?'<button type="button" data-action="delete" data-id="'+escape(id)+'" class="danger">Delete</button>':'')+'<button type="button" class="secondary" data-action="close">Cancel</button><button type="submit" class="primary">Save anime</button></div></form>');$('#anime-title').addEventListener('input',()=>{clearTimeout(lookupTimer);lookupAbort?.abort();const q=$('#anime-title').value.trim();if(q.length<3){$('#suggestions').innerHTML='';return}$('#suggestions').innerHTML='<small>Searching metadata…</small>';lookupTimer=setTimeout(()=>searchJikan(q),600)});$('#anime-form').onsubmit=async e=>{e.preventDefault();if(!owner||(adminOpen&&!canAdmin()))return;const f=Object.fromEntries(new FormData(e.target));let current=f.current===''?null:Number(f.current),total=Number(f.total);if(total&&current!=null&&current>total){notification('Current episode cannot exceed total.');return}const value={...a,id:f.id||crypto.randomUUID(),title:f.title.trim(),category:f.category,current,total,date:f.date,poster:f.poster.trim(),posterFallback:f.poster.trim()===a.poster?a.posterFallback||'':'',episodeInfo:f.title.trim()===a.title&&total===a.total?a.episodeInfo:null,notes:f.notes.trim(),color:a.color||palettes[items.length%palettes.length],};if(!value.title)return;if(await mutate(()=>storeEntry(value,f.id?a:null),f.id?'Anime updated':'Added to your vault'))closeModal()}}
async function searchJikan(q){lookupAbort=new AbortController();const signal=lookupAbort.signal;try{const res=await fetch('https://api.jikan.moe/v4/anime?q='+encodeURIComponent(q)+'&limit=5',{signal});if(!res.ok)throw Error();const data=(await res.json()).data||[];if(!$('#suggestions')||signal.aborted)return;$('#suggestions').innerHTML='';data.forEach(a=>{const b=document.createElement('button');b.type='button';b.className='suggestion';b.innerHTML='<img alt="" src="'+safeImage(a.images?.jpg?.image_url)+'"><span>'+escape(a.title)+' · '+(a.episodes||'TBA')+' episodes</span>';b.onclick=()=>{const f=$('#anime-form');f.elements.title.value=a.title;f.elements.total.value=a.episodes||0;f.elements.poster.value=a.images?.jpg?.large_image_url||a.images?.jpg?.image_url||'';f.elements.date.value=(a.aired?.from||'').slice(0,10);$('#suggestions').innerHTML=''};$('#suggestions').append(b)});if(!data.length)$('#suggestions').textContent='No match. You can still add this title manually.'}catch(e){if(e.name!=='AbortError'&&$('#suggestions'))$('#suggestions').textContent='Metadata service unavailable right now. Manual entry still works.'}}
function details(id){const a=items.find(x=>x.id===id);if(!a)return;const scope=releaseScope(a);const scopeText=scope?'<p class="episode-source"><b>Matched anime release</b><br>'+escape(scope.title)+(scope.year?' ('+escape(scope.year)+')':'')+' · '+escape(scope.format==='MOVIE'?'Film':scope.format)+'<br><small>Counts refer to this release, not every sequel or season. '+(scope.releaseStatus&&scope.releaseStatus!=='FINISHED'?'Announced total; may change before the release finishes. ':'')+''+(scope.sources||[]).slice(0,2).map((url,i)=>'<a href="'+safeImage(url)+'" target="_blank" rel="noopener noreferrer">Source '+(i+1)+'</a>').join(' · ')+'</small></p>':'';openModal('details','<h2>'+escape(a.title)+'</h2><p><span class="badge">'+escape(a.category)+'</span> &nbsp; '+'Watchlist entry'+'</p><div class="stats" style="grid-template-columns:repeat(2,1fr)"><div class="stat"><small>Watched</small><b>'+(a.current??'—')+'</b></div><div class="stat"><small>'+(scope?.format==='MOVIE'?'Films':'Episodes')+'</small><b>'+(a.total||'—')+'</b></div></div>'+(a.date?'<p>Release date: '+escape(a.date)+'</p>':'')+(a.notes?'<p>'+escape(a.notes)+'</p>':'')+scopeText+'<div class="dialog-actions">'+(owner?'<button class="primary" data-action="edit" data-id="'+escape(id)+'">Edit anime</button>':'')+'<button class="secondary" data-action="close">Close</button></div>')}
let choices=[],spinSession=0;
function wheel(){if(spinning)return;choices=owner?items.filter(x=>x.category==='Planned').map(x=>x.title):[];wheelAngle=0;openModal('wheel','<header class="wheel-heading"><h2>Decision wheel</h2><p>Enter your own options or use the vault planned list. Spins are temporary and never change the collection.</p></header><div class="wheel-layout"><section class="wheel-input-panel" aria-label="Wheel options"><div class="wheel-tools"><button class="secondary" data-action="planned-wheel">Use vault planned list</button><button class="secondary" data-action="custom-wheel">Make my own wheel</button></div><div id="custom-wheel" '+(owner?'hidden':'')+'><label>One option per line<textarea id="custom-entries" maxlength="6000" rows="4" placeholder="Enter any names, titles or choices…"></textarea></label><button class="secondary" data-action="apply-wheel">Use entries</button></div></section><div class="wheel-stage"><div class="wheel-wrap"><span class="pointer">▼</span><canvas width="720" height="720" id="wheel-canvas" aria-label="Random decision wheel"></canvas><span class="wheel-center">AV</span></div></div></div><footer class="wheel-footer"><div class="winner" id="winner" role="status" hidden></div><button class="primary" id="spin-btn" data-action="spin">SPIN THE WHEEL</button></footer>');$('#custom-wheel').hidden=owner;drawWheel()}
function drawWheel(){const canvas=$('#wheel-canvas');if(!canvas)return;const ctx=canvas.getContext('2d'),n=choices.length,screen=Math.max(120,canvas.clientWidth||350);$('#spin-btn').disabled=n<2||spinning;ctx.clearRect(0,0,720,720);ctx.save();ctx.translate(360,360);if(!n){ctx.fillStyle='#185371';ctx.beginPath();ctx.arc(0,0,350,0,Math.PI*2);ctx.fill();ctx.fillStyle='white';ctx.textAlign='center';ctx.font=Math.max(24,Math.min(48,Math.round(12*720/screen)))+'px sans-serif';ctx.fillText('Add options',0,100);ctx.restore();return}const slice=Math.PI*2/n;for(let i=0;i<n;i++){const a=i*slice+wheelAngle,b=a+slice;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,350,a,b);ctx.closePath();ctx.fillStyle=['#176e9b','#398fb2','#16546e','#267c99','#1e918e','#4176ae'][i%6];ctx.fill();ctx.strokeStyle='#141020';ctx.lineWidth=3;ctx.stroke();ctx.save();ctx.rotate(a+slice/2);ctx.fillStyle='#fff';ctx.textAlign='right';ctx.font='600 '+Math.max(16,Math.min(46,15+185/n,Math.round(13*720/screen)))+'px sans-serif';const t=choices[i];if(n<=60||i%Math.ceil(n/36)===0)ctx.fillText(t.length>28?t.slice(0,25)+'…':t,325,7,250);ctx.restore()}ctx.restore();$('#spin-btn').disabled=n<2||spinning}
function spin(){if(choices.length<2||spinning||modalType!=='wheel')return;spinning=true;const session=++spinSession;$('#winner').hidden=true;$('#spin-btn').disabled=true;const n=choices.length,winner=Math.floor(Math.random()*n),slice=2*Math.PI/n,final=(-Math.PI/2-(winner+.5)*slice),start=wheelAngle,delta=((final-start)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)+Math.PI*2*5;let t0=performance.now();const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?300:3700;function frame(now){if(!spinning||modalType!=='wheel'||session!==spinSession)return;const p=Math.min(1,(now-t0)/duration),e=1-Math.pow(1-p,4);wheelAngle=start+delta*e;drawWheel();if(p<1)requestAnimationFrame(frame);else{spinning=false;drawWheel();$('#winner').hidden=false;$('#winner').textContent='✦ Your pick: '+choices[winner];celebrate()}}requestAnimationFrame(frame)}
function celebrate(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(let i=0;i<24;i++){const p=document.createElement('i');p.style.cssText='position:fixed;left:50%;top:50%;width:8px;height:12px;pointer-events:none;z-index:110;background:'+colors[i%colors.length]+';border-radius:2px';document.body.append(p);p.animate([{transform:'translate(0,0) rotate(0deg)',opacity:1},{transform:'translate('+((Math.random()-.5)*580)+'px,'+((Math.random()-.3)*420)+'px) rotate('+Math.random()*900+'deg)',opacity:0}],{duration:1100+Math.random()*500,easing:'ease-out'}).finished.then(()=>p.remove())}}
function importer(){if(!owner)return;importRows=[];openModal('import','<h2>Bulk import your watchlist</h2><p>Drop a document or paste a list. This tool processes text locally and lets you review every entry before saving.</p><div class="dropzone" id="dropzone"><b>Drop .txt, .docx or .pdf files here</b><br><input id="import-files" type="file" multiple accept=".txt,.docx,.pdf"><br><label style="margin-top:10px">Or choose a folder<input id="import-folder" type="file" webkitdirectory multiple></label><small>Files stay in your browser · PDF, DOCX and TXT</small></div><label>Or paste titles / notes<textarea id="import-text" rows="5" placeholder="Pseudo Harem / Giji Harem\nCall of the Night (NF)\nChained Soldier (S-2, Jan 2026)"></textarea></label><label>Target category<select id="target-cat">'+categoryOptions('Completed')+'</select></label><div class="dialog-actions"><button class="secondary" data-action="review-import">Review titles</button></div><div class="import-progress" id="import-progress"></div><div class="review" id="import-review"></div><div class="dialog-actions"><button class="secondary" id="hydrate-import" data-action="hydrate-import" disabled>Match metadata</button><button class="primary" id="confirm-import" data-action="confirm-import" disabled>Confirm & add to vault</button></div>');const dz=$('#dropzone');dz.ondragover=e=>{e.preventDefault();dz.classList.add('drag')};dz.ondragleave=()=>dz.classList.remove('drag');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag');readFiles([...e.dataTransfer.files])};$('#import-files').onchange=e=>readFiles([...e.target.files]);$('#import-folder').onchange=e=>readFiles([...e.target.files].filter(f=>/\.(txt|pdf|docx)$/i.test(f.name)))}
async function readFiles(files){if(!owner||modalType!=='import')return;$('#import-progress').textContent='Reading files locally…';let raw=[];for(const f of files){try{if(f.size>20*1024*1024)throw Error('File exceeds the 20 MB limit');if(f.name.toLowerCase().endsWith('.txt'))raw.push(await f.text());else if(f.name.toLowerCase().endsWith('.docx'))raw.push(await readDocx(f));else if(f.name.toLowerCase().endsWith('.pdf')){const pdfjsLib=await import('./vendor/pdf.min.mjs');pdfjsLib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;const task=pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false,enableScripting:false});try{const pdf=await task.promise;if(pdf.numPages>500)throw Error('PDF exceeds the 500-page import limit');let pages=[],length=0;for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=(await page.getTextContent()).items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('');length+=content.length;if(length>2000000)throw Error('PDF text exceeds the import limit');pages.push(content);page.cleanup()}raw.push(pages.join('\n'))}finally{await task.destroy()}}else throw Error('Unsupported file')}catch(e){notification(f.name+': '+e.message)}}if(modalType!=='import')return;$('#import-text').value=[$('#import-text').value,...raw].filter(Boolean).join('\n');$('#import-progress').textContent=raw.length?'File text ready for review.':'No readable text retrieved.'}
async function readDocx(f){const b=new Uint8Array(await f.arrayBuffer()),v=new DataView(b.buffer);let end=b.length-22;while(end>=0&&v.getUint32(end,true)!==0x06054b50)end--;if(end<0)throw Error('Invalid DOCX');let off=v.getUint32(end+16,true),n=v.getUint16(end+10,true);for(let i=0;i<n;i++){if(v.getUint32(off,true)!==0x02014b50)break;const method=v.getUint16(off+10,true),size=v.getUint32(off+20,true),nl=v.getUint16(off+28,true),el=v.getUint16(off+30,true),cl=v.getUint16(off+32,true),loc=v.getUint32(off+42,true),name=new TextDecoder().decode(b.slice(off+46,off+46+nl));if(name==='word/document.xml'){const start=loc+30+v.getUint16(loc+26,true)+v.getUint16(loc+28,true),data=b.slice(start,start+size),decoded=method===0?data:method===8?new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()):null;if(!decoded)throw Error('Unsupported compression');const xml=new DOMParser().parseFromString(new TextDecoder().decode(decoded),'application/xml');return [...xml.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n')}off+=46+nl+el+cl}throw Error('No document text found')}
function reviewImport(){const text=$('#import-text').value,cat=$('#target-cat').value;const seen=new Set(items.map(a=>a.title.toLowerCase()));importRows=text.split(/\r?\n/).map(s=>s.trim().replace(/^\s*(?:\d+[.)]|[-•*])\s*/,'')).filter(Boolean).map(s=>{const match=s.match(/\s*(\([^)]*\)|\{[^}]*\})/g)||[];const title=s.replace(/\s*(\([^)]*\)|\{[^}]*\})/g,'').split(/\s+\/\s+/)[0].trim();return {title,notes:match.join(' '),category:cat,include:!!title&&!seen.has(title.toLowerCase())}}).filter(x=>x.title);$('#import-review').innerHTML=importRows.map((r,i)=>'<div class="review-row"><input type="checkbox" aria-label="Include '+escape(r.title)+'" data-review-check="'+i+'" '+(r.include?'checked':'')+'><input type="text" aria-label="Title" data-review-title="'+i+'" value="'+escape(r.title)+'"><select aria-label="Category" data-review-cat="'+i+'">'+categoryOptions(r.category)+'</select></div>').join('');$('#import-progress').textContent=importRows.length+' titles extracted · review duplicates and categories. Local parser · review before saving.';$('#confirm-import').disabled=!importRows.some(x=>x.include);$('#hydrate-import').disabled=!importRows.some(x=>x.include)}
async function hydrateImport(){if(!owner||modalType!=='import')return;const jobs=importRows.filter(r=>r.include);$('#hydrate-import').disabled=true;$('#confirm-import').disabled=true;let matched=0;for(let i=0;i<jobs.length;i++){if(modalType!=='import')return;const r=jobs[i];$('#import-progress').textContent='Matching metadata '+(i+1)+' / '+jobs.length+'…';try{const res=await fetch('https://api.jikan.moe/v4/anime?q='+encodeURIComponent(r.title)+'&limit=5',{signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error();const list=(await res.json()).data||[];const normalize=t=>String(t||'').toLowerCase().replace(/[^a-z0-9]/g,'');const a=list.find(x=>[x.title,x.title_english,x.title_japanese,...(x.title_synonyms||[])].some(t=>normalize(t)===normalize(r.title)));if(a){r.metadata={poster:a.images?.jpg?.large_image_url||'',total:a.episodes||0,date:(a.aired?.from||'').slice(0,10)};matched++}}catch{}await new Promise(r=>setTimeout(r,650))}if(modalType!=='import')return;$('#import-progress').textContent=matched+' exact metadata matches. Unmatched titles can still be added manually.';$('#hydrate-import').disabled=false;$('#confirm-import').disabled=false}
async function saveImport(){if(!owner||(adminOpen&&!canAdmin()))return;const seen=new Set(items.map(a=>a.title.toLowerCase()));const list=[];importRows.forEach(r=>{const t=r.title.trim();if(!r.include||!t||seen.has(t.toLowerCase()))return;seen.add(t.toLowerCase());list.push({id:crypto.randomUUID(),title:t,category:r.category,current:r.category==='Completed'?(r.metadata?.total||null):0,total:r.metadata?.total||0,date:r.metadata?.date||'',poster:r.metadata?.poster||'',posterFallback:'',color:palettes[list.length%palettes.length],notes:r.notes||''})});if(!list.length){notification('No new titles to add');return;}if(await mutate(async()=>{const saved=await authApi.insertEntries(list);items=[...saved,...items]},list.length+' titles added to your vault'))closeModal()}
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.reviewTitle!=null)importRows[Number(t.dataset.reviewTitle)].title=t.value;if(t.dataset.reviewCat!=null)importRows[Number(t.dataset.reviewCat)].category=t.value;if(t.dataset.reviewCheck!=null){importRows[Number(t.dataset.reviewCheck)].include=t.checked;$('#confirm-import').disabled=!importRows.some(x=>x.include)}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action],[data-cat],[data-day]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;const ownerActions=new Set(['add','edit','increment','delete','import','review-import','hydrate-import','confirm-import']);if(['spin','planned-wheel','custom-wheel','apply-wheel'].includes(a)&&modalType!=='wheel')return;if(ownerActions.has(a)&&(!owner||(adminOpen&&!canAdmin()))){notification('Available to the vault owner only');return}if(b.dataset.cat){if(modalType==='command')closeModal();changeCat(b.dataset.cat,!!b.closest('#tabs'));return}if(b.dataset.day){selectedDay=b.dataset.day;renderCalendar();return}if(modalType==='command'&&['calendar','wheel','details','add','import','gallery'].includes(a))closeModal();switch(a){case'grid-view':case'list-view':case'carousel-view':selectCollectionView(a.replace('-view',''));break;case'menu':setMenu($('.mobile-scrim').hidden);break;case'close-menu':setMenu(false);break;case'collapse-sidebar':if(typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches){setMenu(false);break}sidebarCollapsed=!sidebarCollapsed;animateSidebar();try{localStorage.setItem('av-sidebar-collapsed',sidebarCollapsed?'1':'0')}catch{}break;case'focus-search':commandPalette();break;case'auth':auth();break;case'admin-open':openAdmin();break;case'admin-enter':if(adminOpen)requestOwner('admin');break;case'admin-retry':if(canAdmin())renderAdmin();break;case'admin-back':leaveAdmin(false);break;case'admin-signout':logoutOwner();break;case'close':authRun++;closeModal();break;case'owner':requestOwner('inline');break;case'owner-signout':logoutOwner();break;case'owner-reset-pin':ownerAuth.clearPin();logoutOwner();break;case'guest':lockOwner();break;case'add':edit();break;case'edit':edit(id);break;case'details':details(id);break;case'increment':if(owner){const x=items.find(y=>y.id===id);if(x&&x.category!=='Completed'&&(!x.total||x.current<x.total)){mutate(()=>storeEntry({...x,current:(x.current??0)+1},x),'Episode progress updated')}}break;case'delete':if(owner){const x=items.find(y=>y.id===id);if(x&&confirm('Remove '+x.title+' from the collection?')){mutate(async()=>{await authApi.deleteEntry(x);items=items.filter(y=>y.id!==id)},'Anime removed').then(ok=>{if(ok)closeModal()})}}break;case'browse':if(apiReady)finishPendingCards();$('.collection').scrollIntoView({behavior:'smooth',block:'start'});break;case'calendar':calVisible=true;renderCalendar();setMenu(false);$('#calendar')?.scrollIntoView({behavior:'smooth',block:'center'});break;case'prev-month':calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()-1,1);renderCalendar();break;case'next-month':calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,1);renderCalendar();break;case'wheel':wheel();break;case'gallery':openGallery();break;case'spiral-gallery':openGallery('helix');break;case'planned-wheel':if(!spinning){choices=items.filter(x=>x.category==='Planned').map(x=>x.title);$('#custom-wheel').hidden=true;$('#winner').hidden=true;drawWheel()}break;case'custom-wheel':if(!spinning)$('#custom-wheel').hidden=!$('#custom-wheel').hidden;break;case'apply-wheel':if(!spinning){const proposed=$('#custom-entries').value.split(/\n/).map(x=>x.trim().slice(0,100)).filter(Boolean).slice(0,60);if(proposed.length<2){notification('Enter at least two choices to spin');break}choices=proposed;wheelAngle=0;$('#winner').hidden=true;drawWheel();notification(choices.length+' options ready to spin')}break;case'spin':spin();break;case'import':importer();break;case'review-import':reviewImport();break;case'hydrate-import':hydrateImport();break;case'confirm-import':saveImport();break;case'reset-search':query='';$('#search').value='';$('#clear-search').hidden=true;changeCat('All');break}});
$('#search').addEventListener('input',e=>{query=e.target.value;$('#clear-search').hidden=!query;render()});$('#clear-search').onclick=()=>{$('#search').value='';query='';$('#clear-search').hidden=true;render();$('#search').focus()};$('#sort').onchange=e=>{sort=e.target.value;render()};document.addEventListener('keydown',e=>{if($('#infinite-gallery')&&!$('#infinite-gallery').hidden)return;if(adminOpen){if(e.key==='Escape'&&modalType)closeModal();return}if(e.key==='Escape'){if(!$('#modal').hidden)closeModal();else setMenu(false)}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(modalType==='command')closeModal();else commandPalette()}if(modalType==='command'&&['ArrowDown','ArrowUp','Enter'].includes(e.key)){const rows=$$('.command-row'),input=$('#command-query'),active=document.activeElement,index=rows.indexOf(active);if(e.key==='Enter'&&active===input&&rows.length){e.preventDefault();rows[0].click()}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(e.key==='ArrowUp'&&index<=0){input.focus()}else if(rows.length)rows[(index+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length].focus()}}});syncSidebar();
async function initialize(){try{items=await authApi.loadCollection();apiReady=true;render(true);if(location.hash==='#infinite-gallery')openGallery();else if(location.hash==='#admin')openAdmin(false);const pending=takePendingOwnerAction();if(pending==='auth')auth();else if(pending==='admin'&&!adminOpen)openAdmin();else if(pending==='verify-admin')requestOwner('admin');else if(pending==='verify-inline')requestOwner('inline')}catch(e){collectionFailed=true;render(true);notification('Cannot load collection. Reload to retry.');$('#list-count').textContent='Collection unavailable · refresh to retry'}finally{if(document.documentElement){document.documentElement.dataset.vaultAppReady='true';document.dispatchEvent(new Event('vault:app-ready'))}}}
initialize();
authApi.onSignedOut(()=>{owner=false;adminVerifiedUntil=0;if(adminOpen)renderAdmin();else render(true)});
if(typeof window!=='undefined'&&window.addEventListener){window.addEventListener('popstate',adminRoute);window.addEventListener('hashchange',adminRoute)}if(typeof ResizeObserver!=='undefined'){new ResizeObserver(()=>{if(!document.body.classList.contains('rail-shifting'))syncTabIndicator()}).observe($('#tabs'));document.addEventListener('vault:rail-settled',syncTabIndicator)}
