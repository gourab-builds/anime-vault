// This loader tracks startup readiness, not a fixed-duration animation or
// fictional percent. Only the hero image and main typeface may delay reveal;
// poster requests, gallery modules, and collection offscreen never block it.
export async function waitForCritical(tasks, timeout=1250, timer=setTimeout, cancel=clearTimeout){
 let handle;
 try{return await Promise.race([Promise.allSettled(tasks),new Promise(resolve=>{handle=timer(()=>resolve('budget-exhausted'),timeout)})])}finally{if(handle!=null)cancel(handle)}
}
export async function mountBoot(doc=document,win=window){
 const html=doc.documentElement,loader=doc.getElementById('vault-loader'),app=doc.querySelector('.app');
 if(!loader)return;
 if(html.dataset.vaultLoading!=='true'){
   html.dataset.vaultRevealed='true';loader.hidden=true;doc.dispatchEvent(new Event('vault:revealed'));return;
 }
 if(html.dataset.vaultAppReady!=='true')return; // early watchdog reports a genuine failure
 const status=doc.getElementById('vault-loader-message');
 if(status)status.textContent='Preparing your collection…';
 app?.setAttribute('inert','');
 const hero=new win.Image();
 hero.src=new URL('./hero.webp',doc.baseURI).href;
 const decode=typeof hero.decode==='function'?hero.decode():new Promise(resolve=>{if(hero.complete)resolve();else{hero.onload=resolve;hero.onerror=resolve}});
 const typeface=doc.fonts?.load?.('800 16px "DM Sans"');
 await waitForCritical([decode,typeface].filter(Boolean),1250,win.setTimeout.bind(win),win.clearTimeout.bind(win));
 if(html.dataset.vaultLoading!=='true')return;
 // A frame boundary lets layout settle before the transparent reveal.
 await new Promise(resolve=>win.requestAnimationFrame(resolve));
 loader.setAttribute('aria-hidden','true');
 delete html.dataset.vaultLoading;
 if(!doc.body.classList.contains('gallery-active')&&!doc.body.classList.contains('admin-active'))app?.removeAttribute('inert');
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function revealed(){loader.hidden=true;html.dataset.vaultRevealed='true';doc.dispatchEvent(new Event('vault:revealed'))}
 if(reduced)revealed();else win.setTimeout(revealed,225);
}
if(typeof document!=='undefined')mountBoot().catch(()=>{ /* Inline watchdog prevents a stuck overlay. */ });
