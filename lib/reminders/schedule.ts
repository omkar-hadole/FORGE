import { Temporal } from '@js-temporal/polyfill';
import { type Alert, type Kind, type Schedule } from './rules.ts';

export function nextAlert(kind:Kind, config:Schedule, after:number):Alert|undefined {
  const {prefs,zone,skip}=config;
  if(!prefs[kind] || (kind==='weight'&&!prefs.days.length)) return;
  const today=Temporal.Instant.fromEpochMilliseconds(after).toZonedDateTimeISO(zone).toPlainDate();
  const edits=kind==='gym'?config.changes.map(c=>({...c,date:Temporal.PlainDate.from(c.day)}))
    .sort((a,b)=>a.day.localeCompare(b.day)):[];
  // Only training-day edits can introduce a session beyond the next week.
  const candidates=new Set<string>();
  for(let i=0;i<=8;i++)candidates.add(today.add({days:i}).toString());
  for(const e of edits)if(e.slot.time&&e.day>today.toString())candidates.add(e.day);
  const week=[...config.week];
  let cursor=0;
  for(const day of [...candidates].sort()){
    const date=Temporal.PlainDate.from(day),weekday=date.dayOfWeek%7;
    while(cursor<edits.length&&edits[cursor].day<=day){
      const e=edits[cursor++];week[e.date.dayOfWeek%7]=e.slot;
    }
    if(skip.day===day && skip[kind]) continue;
    const plan=week[weekday];
    if(kind==='weight'&&!prefs.days.includes(weekday)) continue;
    const time=kind==='gym'?plan.time:prefs[kind];
    if(!time) continue;
    const scheduled=date.toZonedDateTime({timeZone:zone,plainTime:time});
    const at=scheduled.epochMilliseconds-(kind==='gym'?prefs.lead*60000:0);
    if(at<=after) continue;
    const copy={
      gym:[plan.name+' at '+plan.time,'First up: '+plan.first+' · '+plan.sets+' sets'],
      weight:['Time for your weigh-in','Add your morning weight to your trend.'],
      creatine:['Creatine today?','Check in to update your creatine streak.'],
      protein:['Protein target today?','Record today’s protein check-in.']
    }[kind];
    return {kind,at,day,title:copy[0],body:copy[1]};
  }
}
