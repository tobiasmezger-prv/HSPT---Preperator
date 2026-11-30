// Safari can emit several return events together. Check once after they settle.
export function watchForegroundUpdates(check:()=>Promise<void>,page:Document=document,browser:Window=window){
 let timer:ReturnType<typeof setTimeout>|undefined;
 const returned=()=>{
  if(timer!==undefined)clearTimeout(timer);
  timer=undefined;
  if(page.visibilityState!=='visible')return;
  timer=setTimeout(()=>{timer=undefined;if(page.visibilityState==='visible')void check().catch(()=>{});},250);
 };
 page.addEventListener('visibilitychange',returned);
 for(const event of ['focus','pageshow','online'])browser.addEventListener(event,returned);
 return()=>{
  if(timer!==undefined)clearTimeout(timer);
  page.removeEventListener('visibilitychange',returned);
  for(const event of ['focus','pageshow','online'])browser.removeEventListener(event,returned);
 };
}
