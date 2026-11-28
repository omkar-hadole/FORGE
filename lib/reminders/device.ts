import { openDB, transact } from '../journal-db.ts';
import { actions, defaults, timerAlert, type Alert, type Prefs, type TimerState, type Schedule } from './rules.ts';

export type Device={key:string;token:string;enabled:boolean;prefs:Prefs;timer:TimerState|null;timerSequence?:number;syncedSequence?:number;config?:Schedule;issue?:string};
const stateKey='reminders:device';
export const fresh=(key:string):Device=>({key,token:crypto.randomUUID()+crypto.randomUUID(),enabled:false,prefs:{...defaults},timer:null});
export async function device(change?:(state:Device|undefined)=>Device|undefined,key?:string):Promise<Device|undefined>{
  const storageKey=key==='demo-v1'?stateKey+':demo':stateKey;
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('journal',change?'readwrite':'readonly'),store=tx.objectStore('journal'),req=store.get(storageKey);
    let result:Device|undefined;
    req.onsuccess=()=>{try{result=change?change(req.result):req.result;if(change&&result)store.put(result,storageKey)}catch{tx.abort()}};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error??Error('Could not save reminder settings.'));
  });
}
export async function api(token:string,body:object,session?:string) {
  const r=await fetch('/api/reminders',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...(session?{'x-forge-session':session}:{})},
    body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Reminder delivery is unavailable.');
}
export function broadcast(name:string){
  if(typeof BroadcastChannel!=='undefined'){const c=new BroadcastChannel(name);c.postMessage('updated');c.close()}
}
export async function setTimer(key:string,timer:TimerState,reg?:ServiceWorkerRegistration,previousId?:string){
  const d=await device(saved=>{
    const old=saved??fresh(key);
    if(old.key!==key||(previousId&&old.timer?.id!==previousId))return old;
    return {...old,timer,timerSequence:(old.timerSequence??0)+1};
  },key);
  if(!d||d.key!==key||d.timer?.id!==timer.id)return;
  broadcast('forge-reminders');
  if(!d.enabled||!d.prefs.rest)return;
  const tag='forge-rest';
  const alert=timer.end?timerAlert(timer,false):null;
  try{
    if(!reg && typeof window!=='undefined')reg=await navigator.serviceWorker?.getRegistration();
    if(reg){
      if(alert)await display(reg,alert,key);
      else (await reg.getNotifications({tag})).forEach(n=>n.close());
    }
  }finally{await syncTimer(d)}
}
export async function syncTimer(d:Device){
  if(!d.enabled||!d.timer||!d.timerSequence||d.syncedSequence===d.timerSequence)return;
  const t=d.timer;
  try{
    await api(d.token,{op:'timer',sequence:d.timerSequence,alert:d.prefs.rest&&t.end&&t.end>Date.now()?timerAlert(t,true):null});
    await device(old=>old?.key===d.key&&old.timerSequence===d.timerSequence?{...old,syncedSequence:d.timerSequence,issue:undefined}:old);
  }catch{
    await device(old=>old?.key===d.key&&old.timerSequence===d.timerSequence?{...old,issue:'Rest timer saved here. Background delivery needs a connection.'}:old);
  }
  broadcast('forge-reminders');
}
export async function display(reg:ServiceWorkerRegistration,a:Alert,key:string) {
  const available=(globalThis.Notification as unknown as {maxActions?:number})?.maxActions??2;
  const options:NotificationOptions & {actions:{action:string;title:string}[]}={
    body:a.body,icon:'/icon-192.png',badge:'/mark.svg',tag:'forge-'+(a.kind==='ready'?'rest':a.kind),
    data:{a,key},actions:actions[a.kind].slice(0,available).map(([action,title])=>({action,title}))
  };
  await reg.showNotification(a.title,options);
}
export async function allowed(d:Device,a:Alert){
  if(!d.enabled)return false;
  if(a.kind==='ready'||a.kind==='rest')return d.prefs.rest && d.timer?.id===a.timerId && d.timer?.end===a.at;
  const state=await transact(d.key);
  if(a.kind==='gym')return d.prefs.gym&&!state.sessions[a.day];
  if(a.kind==='weight')return !!d.prefs.weight&&state.bodyWeights?.[a.day]===undefined;
  return !!d.prefs[a.kind]&&!state.checks[a.day]?.[a.kind];
}
export async function act(key:string,a:Alert,action:string,reg?:ServiceWorkerRegistration){
  const d=await device(undefined,key);
  if(!d || d.key!==key || !d.enabled || !actions[a.kind].some(([code])=>code===action))return;
  if(action==='check' && (a.kind==='creatine'||a.kind==='protein')){
    const kind=a.kind;
    await transact(key,s=>({...s,checks:{...s.checks,[a.day]:{...s.checks[a.day],[kind]:true}}}));
    broadcast('forge-journal:'+key);
    if(d.config && d.config.skip.day===a.day){
      const config={...d.config,skip:{...d.config.skip,[kind]:true}};
      await api(d.token,{op:'configure',config}).catch(()=>{});
    }
  }
  if(action==='later')await api(d.token,{op:'later',kind:a.kind,day:a.day,at:a.at});
  if((action==='extend'||action==='end') && d.timer && d.timer.id===a.timerId && d.timer.end===a.at){
    const end=action==='extend'?Math.max(Date.now(),d.timer.end??0)+30000:null;
    await setTimer(key,{...d.timer,id:crypto.randomUUID(),end,remaining:end?end-Date.now():0},reg,a.timerId);
  }
}
