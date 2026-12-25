// Basic opt-in. The Google tag is never injected without explicit permission.
const ID='G-FEJ5DH1247', HOME='https://anime-vault-ina.pages.dev/', TITLE='Anime Vault | Anime Watchlist, Galleries & Release Tracker';
const CONSENT='av-analytics-consent-v1', EXCLUDE='av-analytics-owner-session-v1', PENDING='av-analytics-owner-pending-v1';
const DISABLE='ga-disable-'+ID;
export function mountAnalytics(doc,win){
 const panel=doc.getElementById('analytics-consent'), settings=doc.getElementById('analytics-settings');
 const accept=doc.getElementById('analytics-accept'), decline=doc.getElementById('analytics-decline');
 const loc=win.location;
 win[DISABLE]=true;
 let choice=null,started=false,excluded=false,storageReady=true;
 try{
   choice=win.localStorage.getItem(CONSENT);
   excluded=win.sessionStorage.getItem(EXCLUDE)==='1'||win.localStorage.getItem('av-prod-auth-v1')!==null||win.localStorage.getItem('av-owner-pin-v1')!==null;
   // Verify session storage is writable before starting a tag that may need unloading.
   win.sessionStorage.setItem('av-analytics-storage-check','1');win.sessionStorage.removeItem('av-analytics-storage-check');
 }catch{storageReady=false}
 const publicPage=()=>loc.origin+'/'===HOME&&['/','/index.html'].includes(loc.pathname)&&loc.search===''&&['','#infinite-gallery'].includes(loc.hash);
 const safe=()=>storageReady&&!excluded&&publicPage()&&!doc.body.classList.contains('admin-active')&&!doc.body.classList.contains('owner');
 function eraseCookies(){
  for(const part of doc.cookie.split(';')){
   const name=part.split('=')[0].trim();
   if(!/^(?:_ga(?:_|$)|_?av_ga(?:_|$))/.test(name))continue;
   const expired=name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure';
   doc.cookie=expired;doc.cookie=expired+'; Domain='+loc.hostname;
  }
 }
 function persist(value){choice=value;try{win.localStorage.setItem(CONSENT,value)}catch{storageReady=false}}
 function start(){
  if(choice!=='allow'||started||!safe())return;
  started=true;win[DISABLE]=false;
  win.dataLayer=win.dataLayer||[];
  const gtag=function(){win.dataLayer.push(arguments)};
  win.gtag=gtag;
  gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js',new Date());
  const page={page_location:HOME,page_title:TITLE,page_referrer:'',ignore_referrer:true};
  gtag('config',ID,{...page,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,
    cookie_prefix:'av',cookie_expires:15552000,cookie_update:false,cookie_flags:'Secure;SameSite=Lax'});
  gtag('event','page_view',{...page,send_to:ID});
  const script=doc.createElement('script');script.id='av-google-analytics';script.async=true;script.referrerPolicy='no-referrer';
  script.src='https://www.googletagmanager.com/gtag/js?id='+ID;doc.head.append(script);
 }
 function hide(){if(panel)panel.hidden=true;}
 function show(focus=false){if(panel&&safe()){panel.hidden=false;if(focus)decline?.focus();}}
 function stop(reload){
  win[DISABLE]=true;
  if(started){doc.getElementById('av-google-analytics')?.remove();eraseCookies();if(reload)loc.reload()}
  else eraseCookies();
 }
 // Application calls this BEFORE revealing any owner control. Unload the
 // already-executed tag by reloading with suppression persisted, then resume
 // only the requested first-party action. Owner credentials are never stored here.
 function excludeOwner(action){
  excluded=true;hide();if(settings)settings.hidden=true;
  try{win.sessionStorage.setItem(EXCLUDE,'1');if(started)win.sessionStorage.setItem(PENDING,action)}catch{
    // Fail closed: never leave the loaded Google tag in an owner workspace.
    try{win.localStorage.setItem(CONSENT,'decline')}catch{}
  }
  const reload=started;stop(reload);return reload;
 }
 function takePending(){
  try{const next=win.sessionStorage.getItem(PENDING);win.sessionStorage.removeItem(PENDING);return next}catch{return null}
 }
 if(settings&&panel&&accept&&decline&&safe()){
  settings.hidden=false;settings.addEventListener('click',()=>show(true));
  accept.addEventListener('click',()=>{persist('allow');hide();start();settings.focus({preventScroll:true})});
  decline.addEventListener('click',()=>{persist('decline');hide();stop(true);settings.focus({preventScroll:true})});
  if(choice==='allow')start();else if(choice==='decline')eraseCookies();else show();
 }
 win.addEventListener('storage',e=>{
  if(e.key==='av-prod-auth-v1'||e.key==='av-owner-pin-v1'){if(e.newValue!==null)excludeOwner('');return}
  if(e.key!==CONSENT&&e.key!==null)return;
  choice=e.newValue;if(choice!=='allow')stop(true);
  if(choice==='allow'||choice==='decline')hide();else show();
 });
 win.addEventListener('hashchange',()=>{if(!publicPage()&&started)excludeOwner(loc.hash==='#admin'?'admin':'')});
 return {excludeOwner,takePending};
}
const instance=typeof document==='undefined'?null:mountAnalytics(document,window);
export const excludeOwnerAnalytics=action=>instance?.excludeOwner(action)??false;
export const takePendingOwnerAction=()=>instance?.takePending()??null;
