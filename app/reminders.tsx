'use client';
import {useEffect,useRef,useState} from 'react';
import { Bell, Check, Clock3, Dumbbell, FlaskConical, Scale, Timer, Wheat } from 'lucide-react';
import { Modal } from './components';
import { api, act, broadcast, device, fresh, syncTimer, type Device } from '../lib/reminders/device';
import { actions, defaults, reminderPlan, type Alert, type Prefs } from '../lib/reminders/rules';
import { openDB } from '../lib/journal-db';
import type {State} from '../lib/model';

export async function worker(){
  if(!('serviceWorker' in navigator))throw Error('Open FORGE over HTTPS or localhost to enable device notifications.');
  await navigator.serviceWorker.register(process.env.NODE_ENV==='production'?'/sw.js':'/dev-sw.js',{updateViaCache:'none'});
  return navigator.serviceWorker.ready;
}
export async function detach(key:string){
  const previous=await device(undefined,key);
  if(previous?.key!==key||!previous.enabled)return;
  const d=await device(old=>old?.key===key?{...old,enabled:false,config:undefined}:old,key);
  if(!d||d.key!==key)return;
  if(key==='demo-v1')return;
  const reg=await navigator.serviceWorker?.getRegistration();
  if(reg){
    (await reg.getNotifications()).forEach(n=>n.close());
    const sub=await reg.pushManager?.getSubscription();if(sub)await sub.unsubscribe();
  }
  await api(d.token,{op:'disable'}).catch(()=>{});
  broadcast('forge-reminders');
}
type Intent={key:string;a:Alert;action:string;created:number};
export function useReminders(key:string,s:State|null,sessionToken:()=>Promise<string|undefined>,onOpen:(a:Alert,action:string)=>void){
  const [current,setCurrent]=useState<Device>(),[intent,setIntent]=useState<Intent|null>(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const latest=useRef(onOpen);latest.current=onOpen;
  const config=s&&current?reminderPlan(s,current.prefs):null;
  const demo=key==='demo-v1';
  const signature=config?JSON.stringify(config):'';
  useEffect(()=>{
    let alive=true;
    async function load(){
      const value=await device(undefined,key);
      if(!alive)return;
      if(value&&value.key!==key)await detach(value.key);
      if(!alive)return;
      const d=await device(old=>old?.key===key?old:fresh(key),key);
      if(alive)setCurrent(d);
    }
    void load().catch(()=>{if(alive)setError('Reminder storage is unavailable.')});
    const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('forge-reminders'):null;
    if(channel)channel.onmessage=()=>{void device(undefined,key).then(d=>{if(alive&&d?.key===key)setCurrent(d)})};
    return ()=>{alive=false;channel?.close()};
  },[key]);
  useEffect(()=>{
    if(!s||!current||current.key!==key)return;
    let active=true;
    async function readHandle(handle:string){
      if(!/^[\da-f-]{36}$/.test(handle))return;
      const db=await openDB();if(!active)return;
      const tx=db.transaction('journal','readwrite'),store=tx.objectStore('journal'),req=store.get('notification:'+handle);
      req.onsuccess=()=>{
        const data=req.result as Intent|undefined;
        if(!active||!data||key!==data.key)return;
        store.delete('notification:'+handle);
        if(location.hash==='#notification='+handle)history.replaceState(null,'',location.pathname+location.search);
        if(!current?.enabled||Date.now()-data.created>86400000)return;
        if(data.action==='workout'||data.action==='weigh')latest.current(data.a,data.action);
        else setIntent(data);
      };
    }
    const hash=()=>void readHandle(location.hash.slice('#notification='.length));
    const message=(ev:MessageEvent)=>{if(ev.data?.notification)void readHandle(ev.data.notification)};
    hash();window.addEventListener('hashchange',hash);navigator.serviceWorker?.addEventListener('message',message);
    return ()=>{active=false;window.removeEventListener('hashchange',hash);navigator.serviceWorker?.removeEventListener('message',message)};
  },[key,!!s,current?.key,current?.enabled]);
  useEffect(()=>{
    if(!current?.enabled||!signature||current.key!==key)return;
    let stopped=false,chain=Promise.resolve();
    const sync=()=>{chain=chain.then(async()=>{
      if(stopped)return;
      const d=await device(undefined,key);if(!d?.enabled||d.key!==key)return;
      await syncTimer(d);
      if(JSON.stringify(d.config)===signature)return;
      try{
        const config=JSON.parse(signature);
        await api(d.token,{op:'configure',config});
        await device(old=>old?.key===key?{...old,config}:old);
        if(!stopped)setError('');
      }catch{if(!stopped)setError('Reminder changes are saved here. FORGE will retry when connected.')}
    })};
    const timer=setTimeout(sync,350);window.addEventListener('online',sync);
    const retry=setInterval(sync,30000);
    return ()=>{stopped=true;clearTimeout(timer);clearInterval(retry);window.removeEventListener('online',sync)};
  },[signature,current?.enabled,key]);
  async function enable(){
    if(!s||!current||demo)return;
    setError('');setBusy(true);
    try{
      if(!('Notification' in window)||!('PushManager' in window))throw Error('Use a browser with Web Push. On iPhone, add FORGE to the Home Screen and open it there.');
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw Error('Allow notifications for FORGE in your browser or phone settings.');
      const reg=await worker(),response=await fetch('/api/reminders',{cache:'no-store'}),info=await response.json();
      if(!response.ok)throw Error(info.error);
      const session=info.accountRequired?await sessionToken():undefined;
      if(info.accountRequired&&!session)throw Error('Sign in to FORGE to enable reminders on this hosted device.');
      const publicKey=Uint8Array.from(atob(info.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
      const sub=await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
      const config=reminderPlan(s,current.prefs);
      await api(current.token,{op:'enable',subscription:sub.toJSON(),config},session);
      setCurrent(await device(old=>old?.key===key?{...old,enabled:true,config,issue:undefined}:old));
      broadcast('forge-reminders');
    }catch(e){
      setError(e instanceof Error && /permission denied|notallowed/i.test(e.name+' '+e.message)
        ? 'Push registration was blocked. Open FORGE in a regular browser window and allow notifications in your device settings.'
        : e instanceof Error?e.message:'Could not enable device notifications.');
    }
    finally{setBusy(false)}
  }
  async function disable(){
    setBusy(true);try{await detach(key);setCurrent(await device());setError('')}
    catch{setError('Could not finish turning off notifications. Retry when connected.')}
    finally{setBusy(false)}
  }
  async function prefs(value:Prefs){
    setCurrent(d=>d?.key===key?{...d,prefs:value}:d);
    try{await device(d=>d?.key===key?{...d,prefs:value}:d,key)}
    catch{setError('Could not save reminder preferences on this device.');setCurrent(await device(undefined,key))}

  }
  async function choose(a:Alert,action:string){
    if(action==='workout'||action==='weigh'){latest.current(a,action);setIntent(null);return}
    try{await act(key,a,action,await navigator.serviceWorker?.getRegistration());setIntent(null);setError('')}
    catch{setError('This action needs a connection. Try again.')}
  }
  return {demo,current,busy,error,enable,disable,prefs,intent,choose,close:()=>setIntent(null)};
}
const rows=[
  {kind:'rest',name:'Rest timer',hint:'Rest deadline and next set',Icon:Timer},
  {kind:'gym',name:'Gym reminder',hint:'Training days only',Icon:Dumbbell},
  {kind:'creatine',name:'Creatine',hint:'Daily check-in',Icon:FlaskConical},
  {kind:'protein',name:'Protein',hint:'Daily target',Icon:Wheat},
  {kind:'weight',name:'Weigh-in',hint:'Selected mornings',Icon:Scale},
] as const;
export function ReminderSettings({r,close}:{r:ReturnType<typeof useReminders>;close:()=>void}){
  const p=r.current?.prefs??defaults;
  return <Modal title="Notifications" close={close}><div className="reminder-settings">
    {r.demo?<ReminderPreview/>:<div className="reminder-device"><Bell size={21}/><div><strong>This device</strong><small>{r.current?.enabled?'Notifications enabled':'Notifications off'}</small></div>
      <button className={r.current?.enabled?'quiet-btn':'primary'} disabled={r.busy||!r.current} onClick={r.current?.enabled?r.disable:r.enable}>{r.busy?'Saving…':r.current?.enabled?'Turn off':'Enable'}</button></div>}
    {r.error&&<p className="error" role="status">{r.error}</p>}
    {r.current?.issue&&<p className="muted" role="status">{r.current.issue}</p>}
    {rows.map(({kind,name,hint,Icon})=><div className="reminder-option" key={kind}>
      <div className="reminder-line"><Icon size={18}/><label htmlFor={'reminder-'+kind}><strong>{name}</strong><small>{hint}</small></label>
      <input id={'reminder-'+kind} type="checkbox" role="switch" checked={!!p[kind]} onChange={e=>void r.prefs({...p,[kind]:e.target.checked?defaults[kind]:typeof p[kind]==='boolean'?false:''})}/></div>
      {kind==='gym'&&p.gym&&<label className="reminder-time">Remind me<select value={p.lead} onChange={e=>void r.prefs({...p,lead:+e.target.value})}>{[0,5,15,30,60].map(n=><option key={n} value={n}>{n?n+' min before':'At workout time'}</option>)}</select></label>}
      {kind!=='rest'&&kind!=='gym'&&p[kind]&&<label className="reminder-time"><Clock3 size={14}/>Time<input type="time" aria-label={name+' time'} value={p[kind]} onChange={e=>{if(e.target.value)void r.prefs({...p,[kind]:e.target.value})}}/></label>}
      {kind==='weight'&&p.weight&&<div className="reminder-days" aria-label="Weigh-in days">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d,i)=><button key={d} aria-label={d} aria-pressed={p.days.includes(i)} onClick={()=>void r.prefs({...p,days:p.days.includes(i)?p.days.filter(n=>n!==i):[...p.days,i]})}>{d}</button>)}</div>}
    </div>)}
    <p className="muted reminder-note">Times follow this device’s time zone. Tap a notification to see its actions inside FORGE.</p>
    <button className="quiet-btn" onClick={close}><Check size={16}/>Done</button>
  </div></Modal>;
}
function ReminderPreview(){
  const [kind,setKind]=useState<Alert['kind']>('rest'),[extra,setExtra]=useState(0),[result,setResult]=useState('');
  const copy:Record<Alert['kind'],[string,string]>={
    rest:['Rest · '+(90+extra)+' sec','Leg press · Set 2 of 3'],ready:['Rest complete','Leg press · Set 2 of 3'],
    gym:['Lower B at 18:15','First up: leg press · 3 sets'],creatine:['Creatine today?','Check in to update your streak.'],
    protein:['Protein target today?','Record today’s protein check-in.'],weight:['Time for your weigh-in','Add your morning weight to your trend.']
  };
  function sample(id:string){
    if(id==='extend'){setKind('rest');setExtra(v=>v+30);setResult('')}
    else if(id==='end'){setKind('ready');setResult('')}
    else setResult(({check:'Checked in',later:'Reminder snoozed for 15 minutes',skip:'Skipped for today',workout:'Opens your next set',weigh:'Opens your weigh-in form'})[id]??'');
  }
  return <div className="notification-preview"><label>Demo preview<select aria-label="Notification preview" value={kind==='ready'?'rest':kind} onChange={e=>{
    setKind(e.target.value as Alert['kind']);setResult('');setExtra(0);
  }}>{rows.map(r=><option key={r.kind} value={r.kind}>{r.name}</option>)}</select></label>
    <div className="preview-app"><img src="/mark.svg" width="20" height="20" alt=""/> FORGE</div>
    <strong>{copy[kind][0]}</strong><p>{copy[kind][1]}</p>
    <div className="preview-buttons">{actions[kind].map(([code,text])=><button key={code} onClick={()=>sample(code)}>{text}</button>)}</div>
    {result&&<small role="status">{result}</small>}
  </div>;
}
export function ReminderAction({r}:{r:ReturnType<typeof useReminders>}){
  if(!r.intent)return null;
  const a=r.intent.a;
  return <Modal title={a.title} close={r.close}><div className="form-stack"><p>{a.body}</p>{actions[a.kind].map(([id,label],i)=><button key={id} className={i?'quiet-btn':'primary'} onClick={()=>void r.choose(a,id)}>{label}</button>)}{r.error&&<p role="alert">{r.error}</p>}</div></Modal>;
}
