/// <reference lib="webworker" />
import { act, allowed, device, display } from '../lib/reminders/device.ts';
import { actions, type Alert } from '../lib/reminders/rules.ts';
const sw=globalThis as unknown as ServiceWorkerGlobalScope;
sw.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    const a=event.data?.json() as (Alert & {recipient:string})|undefined,d=await device();
    if(!d)return;
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(d.token)));
    const recipient=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    if(a?.recipient===recipient&&Object.hasOwn(actions,a.kind)&&d&&await allowed(d,a))await display(sw.registration,a,d.key);
  })());
});
async function openAction(key:string,a:Alert,action:string){
  const path=key==='demo-v1'?'/demo':'/';
  const target=new URL(path,sw.location.origin);
  // Keep private reminder details in device storage. The URL carries a one-use handle.
  const handle=crypto.randomUUID();
  const {openDB}=await import('../lib/journal-db.ts');
  const db=await openDB();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('journal','readwrite');tx.objectStore('journal').put({key,a,action,created:Date.now()},'notification:'+handle);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });
  target.hash='notification='+handle;
  const clients=await sw.clients.matchAll({type:'window',includeUncontrolled:true});
  const client=clients.find(c=>new URL(c.url).pathname===path);
  if(client){await client.focus();await client.navigate(target.href)}
  else await sw.clients.openWindow(target.href);
}
sw.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const {key,a}=event.notification.data??{},d=await device();
    if(!d || key!==d.key || !d.enabled || !a || !Object.hasOwn(actions,a.kind))return;
    const action=event.action;
    if(!action || action==='workout' || action==='weigh'){await openAction(key,a,action);return}
    try{await act(key,a,action,sw.registration)}
    catch{await openAction(key,a,'')}
  })());
});
