'use client';
import { useEffect, useState } from 'react';
import { Activity, Bell, ArrowRight, ArrowUpRight, CalendarDays, ChartNoAxesColumnIncreasing, Check, ChevronLeft, ChevronRight, Scale, Dumbbell, Flame, FlaskConical, LockKeyhole, LogIn, LogOut, Moon, Plus, Settings2, Sparkles, Sun, Target, Wheat } from 'lucide-react';
import { demoDate } from '../lib/demo';
import { readDeviceJournal, useJournal, type Update } from '../lib/storage';
import { mergeJournal, sameValue } from '../lib/account-journal';
import type { SupabaseClient } from '@supabase/supabase-js';
import { complete, daysBetween, exerciseDone, format, localDate, monday, nextTraining, planAt, shift, streak, type State } from '../lib/model';
import { Modal, PlanEditor, Workout } from './components';
import { Coach, shortDate } from './insights';
import { detach, ReminderAction, ReminderSettings, useReminders } from './reminders';
import { Progress } from './progress';
import { BodyWeightForm, SetForm } from './logging';
import type { Plan } from '../lib/plan';
const tabs=[['Today',CalendarDays],['Workout',Dumbbell],['Progress',ChartNoAxesColumnIncreasing],['Coach',Sparkles]] as const;
type Tab=typeof tabs[number][0];
const timeLabel=(clock:string)=>clock?new Date('2000-01-01T'+clock).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'';
function Week({s,date,now,pick,edit}:{s:State;date:string;now:string;pick:(d:string)=>void;edit:()=>void}){
  const start=monday(date),days=Array.from({length:7},(_,i)=>shift(start,i));
  return <section className="panel week"><div className="section-head"><h2>Training week</h2><CalendarDays size={18} className="muted"/></div>
    <div className="week-range">{shortDate(start)} – {shortDate(days[6])}</div><div className="week-rows">
    {days.map(d=>{const p=planAt(s,d),active=d===date,done=complete(s.sessions[d]);return <button className={'week-row '+(active?'selected ':'')+(!p.exercises.length?'rest-row':'')} key={d} onClick={()=>pick(d)} aria-current={active?'date':undefined} aria-label={format(d,{weekday:'long'})+', '+p.name}>
      <span className="weekday">{format(d,{weekday:'short'})}</span><span className="day-name">{p.name}</span>
      {done?<Check size={15} className="accent"/>:d===now?<span className="today-pill">Today</span>:<span className={'week-dot '+(!p.exercises.length?'hollow':'')}/>}
    </button>})}</div><button className="week-edit" onClick={edit}><Settings2 size={14}/>Edit weekly plan<ArrowUpRight size={14}/></button></section>;
}
function Habits({s,date,future,update,add}:{s:State;date:string;future:boolean;update:Update;add:()=>void}){
  const habits=s.habits.filter(h=>h.since<=date),checks=s.checks[date]??{},done=habits.filter(h=>checks[h.id]).length;
  return <section className="panel habits"><div className="section-head"><h2>Daily habits</h2><button className="quiet-btn" onClick={add}><Plus size={14}/>Add habit</button></div>
    <div className="habit-list">{habits.map(h=>{const Icon=h.id==='creatine'?FlaskConical:h.id==='protein'?Wheat:Target;return <button className="habit-row" key={h.id} disabled={future} aria-pressed={!!checks[h.id]} onClick={()=>update(old=>({...old,checks:{...old.checks,[date]:{...old.checks[date],[h.id]:!old.checks[date]?.[h.id]}}}))}>
    <span className="habit-icon"><Icon size={19}/></span><span className="habit-text"><strong>{h.name}</strong><small>{checks[h.id]?'Checked in':future?'Upcoming':'Daily check-in'}</small></span><span className={'check '+(checks[h.id]?'on':'')}>{checks[h.id]&&<Check size={15}/>}</span></button>})}</div>
    <div className="habit-foot"><span>{done} of {habits.length} complete</span><progress aria-label="Daily habit completion" value={done} max={habits.length||1}/></div></section>;
}
const streakItems = [
  {id:'workout', label:'Workout', Icon:Flame},
  {id:'creatine', label:'Creatine', Icon:FlaskConical},
  {id:'protein', label:'Protein', Icon:Wheat},
] as const;

function Streaks({s,date}:{s:State;date:string}) {
  return <section className="panel streaks" aria-labelledby="streaks-heading">
    <div className="section-head">
      <h2 id="streaks-heading">Current streaks</h2>
      <Flame size={17} className="accent" aria-hidden="true"/>
    </div>
    <div className="streak-grid">
      {streakItems.map(({id,label,Icon})=>{
        const count = streak(s,date,id);
        const unit = id==='workout'?'session':'day';
        return <div key={id}>
          <span><Icon size={14} aria-hidden="true"/>{label}</span>
          <strong>{count} <small>{unit}{count===1?'':'s'}</small></strong>
        </div>;
      })}
    </div>
  </section>;
}
function Hero({s,date,plan,open,weight,logSet,now}:{s:State;date:string;plan:Plan;open:(d:string)=>void;weight:()=>void;logSet:()=>void;now:string}){
  const rest = !plan.exercises.length;
  const next = nextTraining(s,date);
  const count = plan.exercises.filter(e => exerciseDone(s.sessions[date],e)).length;
  const measurement = s.bodyWeights?.[date];
  return <section className="session-cover">
    <div className="hero"><div className="hero-inner">
      <div className="hero-kicker"><span className="live-dot"/>{rest?'Recovery':'Strength session'}</div>
      <h2>{plan.name}<em>.</em></h2>
      {rest && next ? <button className="next-preview" onClick={() => open(next)}><span>Up next · {format(next,{weekday:'short'})}</span><strong>{planAt(s,next).name} <ArrowUpRight size={16}/></strong></button> :
      <><p>{rest?'No workouts scheduled this week.':plan.exercises.length+' exercises · '+plan.minutes+' min · '+timeLabel(plan.time)}</p>
      <button className="cover-link" onClick={() => open(date)}>{count?'Continue workout':'View session'}<ArrowRight size={16}/></button></>}
    </div></div>
    <div className="quick-log">
      <button onClick={weight} disabled={date>now}><span className="action-symbol"><Scale/></span><span><strong>Log body weight</strong><small>{measurement!==undefined?measurement+' kg recorded':'Weigh-in · kg'}</small></span></button>
      <button onClick={logSet} disabled={date>now}><span className="action-symbol"><Dumbbell/></span><span><strong>Log a set</strong><small>Lifting weight &amp; reps</small></span></button>
    </div>
  </section>;
}
function AddHabit({s,date,update,close}:{s:State;date:string;update:Update;close:()=>void}){
  const [name,setName]=useState(''),[error,setError]=useState('');
  return <Modal title="Add a daily habit" close={close}>{dismiss=><form className="form-stack" onSubmit={ev=>{
    ev.preventDefault();const clean=name.trim();if(!clean || s.habits.some(h=>h.name.toLowerCase()===clean.toLowerCase())){setError('Choose a unique habit name.');return;}
    const habit={id:crypto.randomUUID(),name:clean,since:date};update(old=>({...old,habits:[...old.habits,habit]}));dismiss();
  }}><label>Habit name<input autoFocus maxLength={48} placeholder="e.g. Evening walk" value={name} onChange={ev=>setName(ev.target.value)} required/></label>
  <p className="muted">Daily check-ins begin {shortDate(date)}.</p>{error&&<p role="alert">{error}</p>}<button className="primary">Add habit <Plus size={16}/></button></form>}</Modal>;
}
export default function Journal({demo=false,account,onSignIn,onSignOut}:{
  demo?:boolean;
  account?:{id:string;email?:string;client:SupabaseClient};
  onSignIn?:()=>void;
  onSignOut?:()=>Promise<void>;
}){
  const {state:s,update,error,saving,cloudStatus,cloudError}=useJournal(demo,account?.id,account?.client);
  const [now,setNow]=useState(''),[date,setDate]=useState(''),[tab,setTab]=useState<Tab>(demo?'Workout':'Today');
  const [modal,setModal]=useState<'plan'|'habit'|'settings'|'notifications'|'weight'|'set'|null>(null);
  const [notice,setNotice]=useState('');
  const [signingOut,setSigningOut]=useState(false);
  const [importing,setImporting]=useState(false);
  const [accountError,setAccountError]=useState('');
  const journalKey=demo?'demo-v1':account?'account-v1:'+account.id:'v1';
  const [workoutEntry,setWorkoutEntry]=useState(0);
  const reminders=useReminders(journalKey,s,async()=>account?(await account.client.auth.getSession()).data.session?.access_token:undefined,(alert,action)=>{
    setDate(alert.day);setTab(action==='weigh'?'Today':'Workout');setWorkoutEntry(v=>v+1);
    setModal(action==='weigh'?'weight':alert.kind==='ready'?'set':null);window.scrollTo({top:0});
  });
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(id)},[notice]);
  useEffect(()=>{
    const currentDate = () => demo ? demoDate(localDate()) : localDate();
    let current=currentDate();setNow(current);setDate(current);
    const tick=()=>{const d=currentDate();if(d!==current){const previous=current;current=d;setNow(d);setDate(selected=>selected===previous?d:selected);}};
    const timer=setInterval(tick,15000);window.addEventListener('focus',tick);
    if(process.env.NODE_ENV==='production' && 'serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{});
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick);};
  },[demo]);
  useEffect(()=>{document.documentElement.dataset.theme=s?.theme??'dark'},[s?.theme]);
  if(!s||!date)return <main className="loading"><img src="/mark.svg" alt="" width="44" height="44"/><b>FORGE</b><p role="status">{error||'Opening your journal…'}</p></main>;
  async function importDevice(){
    setImporting(true);setAccountError('');
    try {
      const device=await readDeviceJournal();
      if (!Object.keys(device.sessions).length&&!Object.keys(device.checks).length&&!Object.keys(device.bodyWeights??{}).length&&!device.changes.length&&device.habits.length<=2) {
        setAccountError('There are no device journal entries to import.');
        return;
      }
      const merged=mergeJournal(undefined,s!,device);
      if (sameValue(merged,s)){setNotice('These device entries are already in your journal.');return;}
      if (!await update(account=>mergeJournal(undefined,account,device))) throw new Error();
      setNotice('Device entries added to your account journal.');
    } catch {setAccountError('Could not import the device journal. Please try again.');}
    finally {setImporting(false);}
  }
  const savedLabel=error?'Storage needs attention':saving?'Saving…':
    account&&cloudStatus==='saved'?'Saved to Supabase':
    account&&cloudStatus==='saving'?'Saving to Supabase…':'Saved on this device';
  const changeTab=(t:Tab)=>{setTab(t);window.scrollTo({top:0})};
  const view=(d:string)=>{setDate(d);changeTab('Workout')};
  const plan=planAt(s,date),future=date>now,asOf=future?now:date;
  const nav=<>{tabs.map(([t,Icon])=><button key={t} onClick={()=>changeTab(t)} className={tab===t?'current':''} aria-current={tab===t?'page':undefined}><span className="nav-icon"><Icon size={20}/></span><span>{t}</span></button>)}</>;
  return <><header><div className="topbar"><button className="brand" onClick={()=>{setDate(now);changeTab('Today')}} aria-label="FORGE home"><img src="/mark.svg" alt=""/><span>FORGE</span></button><nav className="desktop-nav" aria-label="Main">{nav}</nav>
    <div className="header-tools"><button className="icon-btn" aria-label="Switch theme" onClick={()=>update(old=>({...old,theme:old.theme==='dark'?'light':'dark'}))}>{s.theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button><span/><button className="icon-btn" aria-label="Settings" onClick={()=>setModal('settings')}><Settings2 size={18}/></button></div></div></header>
    <main className="shell">
    {demo&&<div className="demo-bar"><span><b>Demo journal</b> · Friday simulation</span><a href="/">My journal <ArrowRight size={15}/></a></div>}
    <div className="page-top"><div>
      <h1>{tab}</h1><p className="page-date">{tab==='Coach'?'Weekly review':format(date,{weekday:'long',month:'long',day:'numeric'})}</p></div>
    <div className="date-control"><button aria-label={tab==='Coach'?'Previous week':'Previous day'} onClick={()=>setDate(shift(date,tab==='Coach'?-7:-1))}><ChevronLeft size={17}/></button><button onClick={()=>setDate(now)} title="Return to today">{tab==='Coach'?'Latest':date===now?'Today':shortDate(date)}</button><button aria-label={tab==='Coach'?'Next week':'Next day'} disabled={tab==='Coach'&&monday(date)>=monday(now)} onClick={()=>setDate(shift(date,tab==='Coach'?7:1))}><ChevronRight size={17}/></button></div></div>
    {error&&<p className="error" role="alert">{error}</p>}
    {account&&cloudError&&<p className="error" role="status">{cloudError}</p>}
    <div key={tab} className="tab-content">{tab==='Today'?<div className="stack"><Streaks s={s} date={asOf}/><div className="dashboard"><div className="main-col"><Hero {...{s,date,plan,now}} open={view} weight={()=>setModal('weight')} logSet={()=>setModal('set')}/><Habits {...{s,date,update,future}} add={()=>setModal('habit')}/></div><aside><Week {...{s,date,now}} pick={setDate} edit={()=>setModal('plan')}/></aside></div></div>:
    tab==='Workout'?<div className="dashboard"><Workout key={workoutEntry} {...{s,date,plan,update,future,journalKey}} logSet={()=>setModal('set')} edit={()=>setModal('plan')}/><aside><Week {...{s,date,now}} pick={setDate} edit={()=>setModal('plan')}/></aside></div>:
    tab==='Progress'?<Progress s={s} date={asOf} view={view} log={()=>setModal('weight')}/>:<Coach s={s} date={asOf}/>}</div>
    <footer><span><LockKeyhole size={13}/>{savedLabel}</span><span><Activity size={14}/>Day {Math.max(0,daysBetween(s.start,asOf)+1)} of your journey</span></footer></main>
    <nav className="mobile-nav" aria-label="Mobile main">{nav}</nav>
    {notice&&!error&&<div role="status" className="toast"><Check size={16}/>{notice}</div>}
    {modal==='weight'&&<BodyWeightForm {...{s,date,now,update}} confirm={setNotice} close={()=>setModal(null)}/>}
    {modal==='set'&&<SetForm {...{s,date,now,update}} confirm={setNotice} close={()=>setModal(null)}/>}
    {modal==='habit'&&<AddHabit {...{s,date,update}} close={()=>setModal(null)}/>}
    {modal==='plan'&&<PlanEditor {...{s,date,update}} close={()=>setModal(null)}/>}
    <ReminderAction r={reminders}/>
    {modal==='notifications'&&<ReminderSettings r={reminders} close={()=>setModal(null)}/>}
    {modal==='settings'&&<Modal title="Journal settings" close={()=>setModal(null)}><div className="form-stack"><button className="quiet-btn" onClick={()=>setModal('notifications')}><Bell size={17}/>Notifications</button><label>Journey start date<input type="date" value={s.start} max={now} onChange={ev=>{const start=ev.target.value;if(start && start<=now)update(old=>({...old,start}))}}/></label>{account&&<div className="form-stack"><p className="muted">{account.email}</p>
      <button className="quiet-btn" disabled={importing} onClick={importDevice}>{importing?'Importing…':'Import device journal'}</button>
      <p className="muted">Add entries from Continue on this device to this account. Your existing account records take precedence.</p>
      <button className="quiet-btn" disabled={signingOut} onClick={async()=>{
        setSigningOut(true);setAccountError('');
        try {await detach(journalKey);await onSignOut?.();}
        catch {setAccountError('Could not sign out. Please try again.');}
        finally {setSigningOut(false);}
      }}><LogOut size={17}/>{signingOut?'Signing out…':'Sign out'}</button>
      {accountError&&<p className="error" role="alert">{accountError}</p>}</div>}
    {onSignIn&&<button className="quiet-btn" onClick={()=>{setModal(null);onSignIn()}}><LogIn size={17}/>Sign in</button>}
    {!demo&&<a className="quiet-btn" href="/demo">Explore demo journal <ArrowUpRight size={15}/></a>}
    <p className="muted">Your editable schedule comes from your recurring training calendar. Workouts and habits are saved in this browser.</p>
    <button className="quiet-btn" onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=(demo?'forge-demo-':'forge-')+now+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}>Export journal as JSON <ArrowUpRight size={15}/></button></div></Modal>}
  </>;
}
