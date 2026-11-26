import { baseWeek, type Plan, type Exercise } from './plan.ts';
export type SetLog = { kg: string; reps: string; done: boolean };
export type Session = { plan: Plan; sets: Record<string, SetLog[]> };
export type Habit = { id: string; name: string; since: string };
export type State = {
  version: 1; start: string; theme: 'dark' | 'light';
  bodyWeights?: Record<string, number>;
  changes: { date: string; plan: Plan }[];
  sessions: Record<string, Session>;
  habits: Habit[]; checks: Record<string, Record<string, boolean>>;
};
export const localDate = (value = new Date()) => [value.getFullYear(), String(value.getMonth()+1).padStart(2,'0'), String(value.getDate()).padStart(2,'0')].join('-');
export const parse = (date: string) => new Date(date+'T12:00:00');
export function shift(date: string, days: number) {
  const d = parse(date); d.setDate(d.getDate() + days); return localDate(d);
}
export const monday = (date: string) => shift(date, -(parse(date).getDay()+6)%7);
export const format = (date: string, options: Intl.DateTimeFormatOptions) => parse(date).toLocaleDateString('en-US', options);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b+'T12:00Z') - Date.parse(a+'T12:00Z')) / 86400000);
export const blankSet = (): SetLog => ({kg:'', reps:'', done:false});
export function initial(start: string): State {
  return { version:1, start, theme:'dark', changes:[], sessions:{}, checks:{}, habits:[
    {id:'creatine',name:'Creatine',since:'0001-01-01'}, {id:'protein',name:'Protein',since:'0001-01-01'}
  ] };
}
export function template(s: State, date: string): Plan {
  const weekday = parse(date).getDay();
  const change = s.changes.filter(c => c.date <= date && parse(c.date).getDay() === weekday).sort((a,b)=>b.date.localeCompare(a.date))[0];
  return change?.plan ?? baseWeek[weekday];
}
export const planAt = (s: State, date: string) => s.sessions[date]?.plan ?? template(s,date);
export const setsFor = (session: Session | undefined, e: Exercise): SetLog[] => session?.sets[e.id] ?? Array.from({length:e.sets},blankSet);
export const exerciseDone = (session: Session | undefined, e: Exercise) => setsFor(session,e).every(x=>x.done);
export const complete = (session?: Session) => !!session?.plan.exercises.length && session.plan.exercises.every(e=>exerciseDone(session,e));
export function changeSets(s: State, date: string, id: string, update: (sets: SetLog[])=>SetLog[]): State {
  const session = s.sessions[date] ?? {plan: template(s,date),sets:{}};
  const exercise = session.plan.exercises.find(x=>x.id===id);
  if (!exercise) return s;
  return {...s, sessions:{...s.sessions,[date]:{...session, sets:{...session.sets,[id]:update(setsFor(session,exercise))}}}};
}
export function streak(s: State, date: string, id: string) {
  const workout = id === 'workout';
  const keys = Object.keys(workout ? s.sessions : s.checks).sort();
  if (!keys.length) return 0;
  let count = 0;
  for(let d=date; d>=keys[0]; d=shift(d,-1)) {
    if(workout && !planAt(s,d).exercises.length) continue;
    if(workout ? complete(s.sessions[d]) : s.checks[d]?.[id]) count++;
    else if(d!==date) break;
  }
  return count;
}
export function previous(s: State, date: string, id: string) {
  for (const d of Object.keys(s.sessions).filter(d=>d<date).sort().reverse()) {
    const sets = s.sessions[d].sets[id]?.filter(x=>x.done);
    if (sets?.length) return {date:d,sets};
  }
}
export function totals(s: State, from: string, to: string) {
  let workouts=0, sets=0, volume=0;
  const groups: Record<string,number> = {};
  for(const [date,session] of Object.entries(s.sessions)) {
    if(date<from || date>to) continue;
    if(complete(session)) workouts++;
    for(const e of session.plan.exercises) for(const set of setsFor(session,e)) {
      if(!set.done) continue;
      sets++; volume+=Number(set.kg)*Number(set.reps);
      groups[e.group]=(groups[e.group]??0)+1;
    }
  }
  return {workouts,sets,volume,groups};
}
export function nextTraining(s: State, date: string) {
  for(let i=1;i<=7;i++){ const d=shift(date,i); if(planAt(s,d).exercises.length) return d; }
}
