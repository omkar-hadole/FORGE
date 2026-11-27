import { Activity, Check, ClipboardList } from 'lucide-react';
import { type State, format, monday, shift, totals, planAt } from '../lib/model';
export const shortDate=(d:string)=>format(d,{month:'short',day:'numeric'});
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
