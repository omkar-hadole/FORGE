'use client';

import { useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { complete, format, localDate, monday, parse, setsFor, shift, totals, type State } from '../lib/model';
import { Disclosure } from './components';
import { shortDate } from './insights';
import { WeightPanel } from './logging';

type ProgressProps = {s:State; date:string; view:(date:string)=>void; log:()=>void};
const sections = ['Overview', 'History', 'Records'] as const;
const longDate = (day:string) => format(day,{month:'long',day:'numeric',year:'numeric'});

export function Progress({s,date,view,log}:ProgressProps) {
  const [section,setSection] = useState<typeof sections[number]>('Overview');
  return <div className="stack progress-page">
    <div className="progress-switch" role="group" aria-label="Progress views">
      {sections.map(name=><button key={name} aria-pressed={section===name} onClick={()=>setSection(name)}>{name}</button>)}
    </div>
    {section==='Overview' && <div className="progress-overview">
      <WeeklySummary s={s} date={date}/>
      <WeightPanel {...{s,date,log}}/>
    </div>}
    {section==='History' && <History key={date} {...{s,date,view}}/>}
    {section==='Records' && <Records {...{s,date,view}}/>}
  </div>;
}

function WeeklySummary({s,date}:Pick<ProgressProps,'s'|'date'>) {
  const start=monday(date), end=shift(start,6);
  const sum=totals(s,start,date);
  const groups=Object.entries(sum.groups).sort((a,b)=>b[1]-a[1]);
  const days=Array.from({length:7},(_,i)=>shift(start,i));
  const sets=days.map(d=>d<=date?totals(s,d,d).sets:0);
  const peak=Math.max(1,...sets);
  return <section className="panel">
    <h2>Training this week</h2><p className="progress-date">{shortDate(start)} – {shortDate(end)}</p>
    <dl className="week-summary">
      {[[sum.workouts,'Sessions'],[sum.sets,'Sets'],[sum.volume.toLocaleString(),'Volume (kg)']].map(([value,label])=>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="weekly-set-chart" aria-label="Completed sets by day">
      {days.map((d,i)=><div key={d} aria-label={format(d,{weekday:'long'})+', '+(d>date?'upcoming':sets[i]+' sets')}>
        <small>{d>date?'–':sets[i]}</small>
        <div className="set-track"><i style={{height:sets[i]/peak*100+'%'}}/></div>
        <span>{format(d,{weekday:'short'})}</span>
      </div>)}
    </div>
    <Disclosure className="progress-breakdown" label="Sets by muscle group">
      {groups.length?groups.map(([group,n])=><div className="muscle-row" key={group}>
        <span>{group}</span><i aria-hidden="true" style={{width:n/groups[0][1]*100+'%'}}/><b>{n}</b>
      </div>):<p className="empty">Your first completed set this week will appear here.</p>}
    </Disclosure>
  </section>;
}

function monthStart(day:string, offset=0) {
  const d=parse(day.slice(0,7)+'-01');
  d.setMonth(d.getMonth()+offset);
  return localDate(d);
}

function History({s,date,view}:Omit<ProgressProps,'log'>) {
  const latest=Object.keys(s.sessions).filter(d=>d<=date).sort().at(-1);
  const [selected,select]=useState(latest??date);
  const first=monthStart(selected), next=monthStart(selected,1), gridStart=monday(first);
  const days:string[]=[];
  for(let d=gridStart;d<next;d=shift(d,1)) days.push(d);
  const session=s.sessions[selected];
  function browse(offset:number) {
    const target=monthStart(selected,offset);
    const last=shift(monthStart(target,1),-1);
    const candidate=target.slice(0,8)+(selected.slice(-2)>last.slice(-2)?last.slice(-2):selected.slice(-2));
    select(candidate>date?date:candidate);
  }
  return <section className="panel progress-detail">
    <h2>Workout history</h2>
    <div className="calendar-heading">
      <h3>{format(first,{month:'long',year:'numeric'})}</h3>
      <div><button className="icon-btn" aria-label="Previous month" onClick={()=>browse(-1)}><ChevronLeft size={19}/></button>
        <button className="icon-btn" aria-label="Next month" disabled={next>date} onClick={()=>browse(1)}><ChevronRight size={19}/></button></div>
    </div>
    <div className="history-calendar" role="group" aria-label="Workout dates">
      {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span className="calendar-weekday" key={d}>{d}</span>)}
      {days.map(d=>d<first?<span key={d}/>:<button key={d} disabled={d>date} aria-pressed={d===selected}
        aria-label={longDate(d)+(s.sessions[d]?', workout logged':'')} onClick={()=>select(d)}>
        {Number(d.slice(-2))}{d<=date&&s.sessions[d]&&<i/>}
      </button>)}
    </div>
    <p className="calendar-key"><i/>Workout logged</p>
    <div className="session-result" aria-live="polite">
      <time dateTime={selected}>{format(selected,{weekday:'long',month:'short',day:'numeric'})}</time>
      {session?<><h3>{session.plan.name}</h3><p>{complete(session)?'Completed':'In progress'} · {totals(s,selected,selected).sets} completed sets</p>
        <button className="quiet-btn" onClick={()=>view(selected)}>Open workout <ArrowUpRight size={16}/></button></>:
        <p>No workout logged for this date.</p>}
    </div>
  </section>;
}

type RecordSet = {id:string; name:string; kg:number; reps:number; day:string};
function Records({s,date,view}:Omit<ProgressProps,'log'>) {
  const records=new Map<string,RecordSet>();
  for(const [day,session] of Object.entries(s.sessions).sort(([a],[b])=>a.localeCompare(b))) {
    if(day>date) continue;
    for(const exercise of session.plan.exercises) {
      for(const set of setsFor(session,exercise)) {
        const kg=Number(set.kg), reps=Number(set.reps);
        if(!set.done || !set.kg || !set.reps || !Number.isFinite(kg) || !Number.isFinite(reps)) continue;
        const best=records.get(exercise.id);
        if(!best || kg>best.kg || (kg===best.kg && reps>best.reps))
          records.set(exercise.id,{id:exercise.id,name:exercise.name,kg,reps,day});
      }
    }
  }
  const byDay=new Map<string,RecordSet[]>();
  const lifts=[...records.values()].sort((a,b)=>b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
  for(const lift of lifts) {
    const group=byDay.get(lift.day);
    if(group) group.push(lift);
    else byDay.set(lift.day,[lift]);
  }
  return <section className="record-book" aria-labelledby="records-heading">
    <div className="record-heading">
      <h2 id="records-heading">Personal records</h2>
      {records.size>0 && <span>{records.size} {records.size===1?'lift':'lifts'}</span>}
    </div>
    {byDay.size ? Array.from(byDay,([day,group])=><section key={day} className="record-session" aria-labelledby={'records-'+day}>
      <h3 id={'records-'+day} className="record-dateline">
        <time dateTime={day}>{format(day,{month:'short',day:'numeric',year:'numeric'})}</time>
      </h3>
      <ul>{group.map(record=><li key={record.id}>
        <button className="record-row" onClick={()=>view(day)}>
          <span className="record-name">{record.name}</span>
          <span className="record-set"><b>{record.kg}</b> kg <span>×</span> {record.reps}<span className="sr-only"> reps</span></span>
          <span className="sr-only">Open workout from {longDate(day)}</span>
        </button>
      </li>)}</ul>
    </section>) : <p className="empty">Complete a set with weight and reps to see your first personal record.</p>}
  </section>;
}
