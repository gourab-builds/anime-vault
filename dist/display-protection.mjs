// This is a UI preference only. It is not a security or privacy boundary.
export function editableTarget(target){
 return !!target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]');
}
export function protectDisplay(doc=document){
 function prevent(e){
   if(editableTarget(e.target)||editableTarget(doc.activeElement))return;
   e.preventDefault();
 }
 doc.addEventListener('selectstart',prevent);
 doc.addEventListener('copy',prevent);
 return ()=>{doc.removeEventListener('selectstart',prevent);doc.removeEventListener('copy',prevent)}
}
if(typeof document!=='undefined')protectDisplay();
