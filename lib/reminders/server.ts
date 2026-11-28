import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { dailyKinds, type Alert, type Schedule } from './rules.ts';
import { nextAlert } from './schedule.ts';

const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), day=z.iso.date();
const slot=z.object({name:z.string().max(120),time:z.union([clock,z.literal('')]),first:z.string().max(120),sets:z.number().int().min(0).max(100)});
const schedule=z.object({
  zone:z.string().max(80).refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true}catch{return false}}),
  prefs:z.object({gym:z.boolean(),rest:z.boolean(),lead:z.number().int().min(0).max(60),
    creatine:clock.or(z.literal('')),protein:clock.or(z.literal('')),weight:clock.or(z.literal('')),days:z.array(z.number().int().min(0).max(6)).max(7)}),
  skip:z.object({day,gym:z.boolean(),creatine:z.boolean(),protein:z.boolean(),weight:z.boolean()}),
  week:z.array(slot).length(7),changes:z.array(z.object({day,slot})).max(4000)
});
const sub=z.object({endpoint:z.url().max(2048).refine(v=>{
  if(!URL.canParse(v))return false;
  const u=new URL(v);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
    (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)||
      u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com')||u.hostname.endsWith('.push.services.mozilla.com'));
}),keys:z.object({p256dh:z.string().regex(/^[\w-]{87}=?$/),auth:z.string().regex(/^[\w-]{22}={0,2}$/)})});
const ready=z.object({kind:z.literal('ready'),day,title:z.literal('Rest complete'),body:z.string().max(240),at:z.number().int(),timerId:z.uuid()});
export const command=z.discriminatedUnion('op',[
  z.object({op:z.literal('enable'),subscription:sub,config:schedule}),
  z.object({op:z.literal('configure'),config:schedule}),z.object({op:z.literal('disable')}),
  z.object({op:z.literal('timer'),sequence:z.number().int().positive(),alert:ready.nullable()}),
  z.object({op:z.literal('later'),kind:z.enum(['gym','creatine','protein']),day,at:z.number().int()}),
]);
type Command=z.infer<typeof command>;
type Job=Alert & {retryAt?:number};
const dueAt=(a:Job)=>a.retryAt??a.at;
type Device={timerSequence?:number;sub:z.infer<typeof sub>;config:Schedule;jobs:Partial<Record<Alert['kind'],Job>>;last:Partial<Record<Alert['kind'],Alert>>};
type Row={id:string;revision:number;device:Device;due:number};
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export const hosted=!!process.env.VERCEL || process.env.FORGE_PUSH_STORE==='supabase';
export async function canEnroll(accessToken:string){
  if(!hosted)return true;
  if(!accessToken)return false;
  const {data,error}=await cloud().auth.getUser(accessToken);return !error&&!!data.user;
}
let db:DatabaseSync|undefined;
function sqlite(){
  if(db) return db;
  const dir=process.env.FORGE_PUSH_DIR||path.join(process.cwd(),'.forge-push');
  mkdirSync(dir,{recursive:true,mode:0o700});
  db=new DatabaseSync(path.join(dir,'reminders.sqlite'));
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,endpoint TEXT UNIQUE,revision INTEGER,device TEXT,due INTEGER); CREATE INDEX IF NOT EXISTS due_idx ON devices(due); CREATE TABLE IF NOT EXISTS keys(id INTEGER PRIMARY KEY,value TEXT);');
  return db;
}
function cloud(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key) throw Error('Configure the reminder database on this server.');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function keys(){
  if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY)return {publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY};
  if(hosted) throw Error('Configure the Web Push keys on this server.');
  const conn=sqlite();
  if(!conn.prepare('SELECT id FROM keys WHERE id=1').get())conn.prepare('INSERT OR IGNORE INTO keys VALUES (1,?)').run(JSON.stringify(webpush.generateVAPIDKeys()));
  return JSON.parse(conn.prepare('SELECT value FROM keys WHERE id=1').get()!.value as string) as ReturnType<typeof webpush.generateVAPIDKeys>;
}
export const publicKey=()=>keys().publicKey;
async function read(id:string):Promise<Row|undefined>{
  if(hosted){const {data,error}=await cloud().from('forge_push_devices').select('*').eq('id',id).maybeSingle();if(error)throw error;return data??undefined}
  const r=sqlite().prepare('SELECT * FROM devices WHERE id=?').get(id);
  if(r)return {id,revision:Number(r.revision),due:Number(r.due),device:JSON.parse(r.device as string)};
}
async function save(id:string,rev:number,device:Device|null){
  const due=device?Math.min(...Object.values(device.jobs).map(dueAt),8640000000000000):0;
  const row=device?{id,device,due,revision:rev+1,endpoint:hash(device.sub.endpoint)}:null;
  if(hosted){
    const t=cloud().from('forge_push_devices');
    const q=!row?t.delete().eq('id',id).eq('revision',rev):rev?t.update(row).eq('id',id).eq('revision',rev):t.insert(row);
    const {data,error}=await q.select('id');
    if(error?.code==='23505')return false;
    if(error)throw error;
    return !!data?.length;
  }
  const conn=sqlite();
  if(!row)return !!conn.prepare('DELETE FROM devices WHERE id=? AND revision=?').run(id,rev).changes;
  const args=[JSON.stringify(device),due,row.endpoint,id];
  if(!rev)return !!conn.prepare('INSERT OR IGNORE INTO devices(device,due,endpoint,id,revision) VALUES(?,?,?,?,1)').run(...args).changes;
  return !!conn.prepare('UPDATE devices SET device=?,due=?,endpoint=?,revision=revision+1 WHERE id=? AND revision=?').run(...args,rev).changes;
}
function refresh(d:Device,now:number){
  for(const k of dailyKinds){
    const pending=d.jobs[k],last=d.last[k];
    const next=nextAlert(k,d.config,now);
    // Keep an explicit snooze unless the user has already logged the entry or disabled it.
    if(pending&&last&&pending.day===last.day&&pending.at>now&&d.config.prefs[k]&&!(d.config.skip.day===pending.day&&d.config.skip[k]))continue;
    if(next&&next.day===last?.day) d.jobs[k]=nextAlert(k,d.config,next.at);
    else d.jobs[k]=next;
    if(!d.jobs[k])delete d.jobs[k];
  }
  if(!d.config.prefs.rest)delete d.jobs.ready;
}
export async function applyCommand(token:string,c:Command){
  const id=hash(token),now=Date.now();
  for(let i=0;i<5;i++){
    const row=await read(id);
    if(!row&&c.op==='disable')return;
    if(!row&&c.op!=='enable')throw Error('Device reminders need to be enabled again.');
    if(c.op==='disable'){if(await save(id,row!.revision,null))return;continue}
    const d=row?.device??{sub:(c as Extract<Command,{op:'enable'}>).subscription,jobs:{},last:{},config:(c as Extract<Command,{op:'enable'}>).config};
    if(c.op==='enable'||c.op==='configure'){
      if(c.op==='enable')d.sub=c.subscription;
      d.config=c.config;refresh(d,now);
    }else if(c.op==='timer'){
      if(c.sequence<=(d.timerSequence??0))return;
      d.timerSequence=c.sequence;
      if(c.alert&&d.config.prefs.rest&&c.alert.at>now-10000&&c.alert.at<now+3600000)d.jobs.ready=c.alert;
      else delete d.jobs.ready;
    }else if(c.op==='later'){
      const last=d.last[c.kind];
      if(last?.day===c.day&&last.at===c.at&&d.config.prefs[c.kind]&&!(d.config.skip.day===c.day&&d.config.skip[c.kind]))d.jobs[c.kind]={...last,at:now+900000};
    }
    if(await save(id,row?.revision??0,d))return;
  }
  throw Error('The reminder changed. Please retry.');
}
export async function dispatch(send=webpush.sendNotification){
  const now=Date.now();
  let ids:string[];
  if(hosted){const {data,error}=await cloud().from('forge_push_devices').select('id').lte('due',now).order('due').limit(60);if(error)throw error;ids=data.map(r=>r.id)}
  else ids=sqlite().prepare('SELECT id FROM devices WHERE due<=? ORDER BY due LIMIT 60').all(now).map(r=>String(r.id));
  await Promise.all(ids.map(async id=>{
    const row=await read(id);
    if(!row||row.due>now)return;
    const pending=Object.values(row.device.jobs).filter(a=>dueAt(a)<=now);
    const lease=now+60000;
    for(const a of pending){
      row.device.jobs[a.kind]={...a,retryAt:lease};
      row.device.last[a.kind]=a;
    }
    if(!await save(id,row.revision,row.device))return;
    for(const job of pending){
      const {retryAt:_,...alert}=job;
      const ttl=alert.kind==='ready'?120:900;
      const secondsLeft=ttl-Math.floor((Date.now()-alert.at)/1000);
      let outcome:'advance'|'retry'|'remove'='advance';
      if(secondsLeft>0){
        try{await send(row.device.sub,JSON.stringify({...alert,recipient:id}),{TTL:secondsLeft,urgency:'high',timeout:8000,
          vapidDetails:{subject:process.env.VAPID_SUBJECT||'https://github.com/omkar-hadole/FORGE',...keys()}})}
        catch(e){
          const status=(e as {statusCode?:number}).statusCode;
          outcome=status===404||status===410?'remove':'retry';
        }
      }
      // A click, schedule edit, or cancellation may arrive while the provider responds.
      for(let i=0;i<5;i++){
        const latest=await read(id);
        const current=latest?.device.jobs[alert.kind];
        if(!latest||current?.retryAt!==lease||current.at!==alert.at)break;
        if(outcome==='remove'){
          if(await save(id,latest.revision,null))return;
          continue;
        }
        if(outcome==='retry')current.retryAt=Date.now()+15000;
        else{
          delete latest.device.jobs[alert.kind];
          if(alert.kind!=='ready'&&alert.kind!=='rest'){
            const next=nextAlert(alert.kind,latest.device.config,Date.now());
            if(next)latest.device.jobs[alert.kind]=next;
          }
        }
        if(await save(id,latest.revision,latest.device))break;
      }
    }
  }));
}
export function validDispatch(request:Request){
  return !!process.env.CRON_SECRET && hash(request.headers.get('authorization')??'')===hash('Bearer '+process.env.CRON_SECRET);
}
