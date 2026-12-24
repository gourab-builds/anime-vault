// The branded splash follows the real data-ready signal rather than waiting
// for the old eight-second watchdog when asynchronous initialization wins the race.
export async function waitForCritical(tasks, timeout=1250, timer=setTimeout, cancel=clearTimeout){
 let handle;
 try{return await Promise.race([Promise.allSettled(tasks),new Promise(resolve=>{handle=timer(()=>resolve('budget-exhausted'),timeout)})])}finally{if(handle!=null)cancel(handle)}
}
export function waitForAppReady(doc,win,budget=1600){
 if(doc.documentElement.dataset.vaultAppReady==='true')return Promise.resolve('ready');
 return new Promise(resolve=>{
   let timer;
   const done=(value)=>{win.clearTimeout(timer);doc.removeEventListener('vault:app-ready',onReady);resolve(value)};
   const onReady=()=>done('ready');
   doc.addEventListener('vault:app-ready',onReady,{once:true});
   timer=win.setTimeout(()=>done('background'),budget);
   if(doc.documentElement.dataset.vaultAppReady==='true')onReady();
 });
}
export async function mountBoot(doc=document,win=window){
 const html=doc.documentElement,loader=doc.getElementById('vault-loader'),app=doc.querySelector('.app');
 if(!loader)return;
 const revealed=()=>{if(html.dataset.vaultRevealed==='true')return;loader.hidden=true;html.dataset.vaultRevealed='true';doc.dispatchEvent(new Event('vault:revealed'))};
 if(html.dataset.vaultLoading!=='true'){revealed();return;}
 app?.setAttribute('inert','');
 await waitForAppReady(doc,win);
 if(html.dataset.vaultLoading!=='true')return;
 // Hero and font have already been preloaded: neither blocks navigation.
 await new Promise(resolve=>win.requestAnimationFrame(resolve));
 if(html.dataset.vaultLoading!=='true')return;
 loader.setAttribute('aria-hidden','true');
 delete html.dataset.vaultLoading;
 if(!doc.body.classList.contains('gallery-active')&&!doc.body.classList.contains('admin-active'))app?.removeAttribute('inert');
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduced)revealed();else win.setTimeout(revealed,225);
}
if(typeof document!=='undefined')mountBoot().catch(()=>{ /* The inline short watchdog also releases the overlay. */ });
