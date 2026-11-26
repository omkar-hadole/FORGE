import { Activity, ArrowUpRight, ChartNoAxesColumnIncreasing, Check, ClipboardList, Dumbbell, Trophy } from 'lucide-react';
import { type State, complete, format, monday, shift, totals, setsFor, planAt } from '../lib/model';
import { WeightPanel } from './logging';
export const shortDate=(d:string)=>format(d,{month:'short',day:'numeric'});
export function Progress({s,date,view,log}:{s:State;date:string;view:(d:string)=>void;log:()=>void}){
  const week=monday(date), sum=totals(s,week,date);
  const history=Object.entries(s.sessions).filter(([d])=>d<=date).sort(([a],[b])=>b.localeCompare(a));
  const records=new Map<string,{name:string;kg:number;reps:number}>();
  for(const [,session] of history) for(const e of session.plan.exercises) for(const set of setsFor(session,e)){
    if(!set.done || !set.kg || !set.reps)continue;
    const old=records.get(e.id),kg=+set.kg,reps=+set.reps;
    if(!old || old.kg<kg || (old.kg===kg && old.reps<reps))records.set(e.id,{name:e.name,kg,reps});
  }
  const rows=Array.from({length:7},(_,i)=>{const d=shift(week,i);return {d,n:d<=date?totals(s,d,d).sets:0}});
  const max=Math.max(1,...rows.map(x=>x.n));
  return <div className="stack"><WeightPanel {...{s,date,log}}/><div className="training-stats"><h2>This week</h2><div className="metrics">{[[sum.workouts,'Sessions'],[sum.sets,'Sets'],[sum.volume.toLocaleString()+' kg','Volume']].map(([v,n])=><div className="panel metric" key={n}><b>{v}</b><span>{n}</span></div>)}</div></div>
   <div className="two-col"><section className="panel"><div className="section-head"><h2>Weekly training</h2><ChartNoAxesColumnIncreasing className="accent" size={20}/></div><p className="muted">Completed sets · {shortDate(week)} – {shortDate(shift(week,6))}</p><div className="chart">{rows.map(({d,n})=><div key={d}><b>{n}</b><i style={{height:Math.max(2,n/max*85)}}/><small>{format(d,{weekday:'short'})}</small></div>)}</div></section>
   <section className="panel"><div className="section-head"><h2>Muscle volume</h2><Activity size={20} className="accent"/></div>{Object.keys(sum.groups).length?Object.entries(sum.groups).sort((a,b)=>b[1]-a[1]).map(([g,n])=><div className="stat-row" key={g}><span>{g}</span><b>{n} sets</b></div>):<p className="empty">Complete a set to see this week’s training by muscle group.</p>}</section></div>
   <div className="two-col"><section className="panel"><div className="section-head"><h2>Personal records</h2><Trophy size={19} className="accent"/></div>{records.size?[...records].map(([id,r])=><div className="stat-row" key={id}><span>{r.name}</span><b>{r.kg} kg × {r.reps}</b></div>):<p className="empty">Log weight and reps on a completed set to add your first record.</p>}</section>
   <section className="panel"><div className="section-head"><h2>Workout history</h2><Dumbbell size={19} className="accent"/></div>{history.length?history.map(([d,p])=><button className="history-row" key={d} onClick={()=>view(d)}><span><strong>{p.plan.name}</strong><small>{shortDate(d)} · {complete(p)?'Complete':'In progress'}</small></span><ArrowUpRight size={16}/></button>):<p className="empty">Your sessions will appear here as you log them.</p>}</section></div></div>;
}
export function Coach({s,date}:{s:State;date:string}){
  const end=shift(monday(date),-1),start=shift(end,-6),sum=totals(s,start,end);
  const days=Array.from({length:7},(_,i)=>shift(start,i));
  const trainingDays=days.filter(d=>planAt(s,d).exercises.length).length;
  return <div className="report-grid"><section className="panel coach">
    <div className="report-dateline"><span className="kicker"><ClipboardList size={16}/>Monday edition</span><span>{format(end,{year:'numeric'})}</span></div>
    <h2 className="report-title">The weekly review<span>.</span></h2>
    <p className="report-period">{shortDate(start)} — {shortDate(end)}</p>
    <div className="report-score"><strong>{sum.workouts}<small> / {trainingDays}</small></strong><span>scheduled sessions completed</span></div>
    <div className="report-pair"><div><b>{sum.sets}</b><span>Completed sets</span></div><div><b>{sum.volume.toLocaleString()} <small>kg</small></b><span>Recorded volume</span></div></div>
    <p className="report-summary">{sum.sets?'Calculated from completed sets in your journal for this week.':'Your first completed set in this period will appear in this review.'}</p>
  </section><section className="panel consistency"><div className="section-head"><h2>Habit consistency</h2><Activity size={19} className="accent"/></div>
    <p className="muted">{shortDate(start)} – {shortDate(end)}</p>
    {s.habits.filter(h=>h.since<=end).map(h=>{
      const count=days.filter(d=>s.checks[d]?.[h.id]).length;
      return <div className="habit-week" key={h.id}><div className="section-head"><strong>{h.name}</strong><span>{count} check-ins</span></div>
        <div className="consistency-days">{days.map(d=><div key={d} title={d} aria-label={d+(s.checks[d]?.[h.id]?' checked in':' no check-in')}><i className={s.checks[d]?.[h.id]?'filled':''}>{s.checks[d]?.[h.id]?<Check size={14}/>: '·'}</i><small>{format(d,{weekday:'narrow'})}</small></div>)}</div>
      </div>;
    })}
  </section></div>;
}
