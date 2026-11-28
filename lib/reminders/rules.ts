import { baseWeek, type Plan } from '../plan.ts';
import { localDate, type State } from '../model.ts';

export const dailyKinds=['gym','creatine','protein','weight'] as const;
export type Kind=typeof dailyKinds[number];
export type AlertKind=Kind|'rest'|'ready';
export type Prefs={rest:boolean;gym:boolean;lead:number;creatine:string;protein:string;weight:string;days:number[]};
export const defaults:Prefs={rest:true,gym:true,lead:15,creatine:'09:00',protein:'20:00',weight:'07:30',days:[1,3,5]};
export type Slot={time:string;name:string;first:string;sets:number};
function slot(p:Plan):Slot {
  return {time:p.exercises.length?p.time:'',name:p.name,first:p.exercises[0]?.name??'',sets:p.exercises[0]?.sets??0};
}
export function reminderPlan(s:State,prefs:Prefs) {
  const today=localDate();
  // Recurring templates and dated exceptions keep working while the app is closed.
  return {prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,week:baseWeek.map(slot),
    changes:s.changes.map(c=>({day:c.date,slot:slot(c.plan)})), skip:{
      gym:!!s.sessions[today],creatine:!!s.checks[today]?.creatine,protein:!!s.checks[today]?.protein,
      weight:s.bodyWeights?.[today]!==undefined,day:today
    }};
}
export type Schedule=ReturnType<typeof reminderPlan>;
export type Alert={kind:AlertKind;day:string;title:string;body:string;at:number;timerId?:string};
export const actions:Record<AlertKind,readonly [string,string][]>={
  gym:[['workout','Start workout'],['later','In 15 min']],
  creatine:[['check','Log creatine'],['later','In 15 min']],
  protein:[['check','Target met'],['later','In 15 min']],
  weight:[['weigh','Log weight'],['skip','Skip today']],
  rest:[['extend','+30 sec'],['end','End rest']],
  ready:[['workout','Open set'],['extend','+30 sec']]
};
export type TimerState={id:string;day:string;body:string;duration:number;remaining:number;end:number|null};
export function timerAlert(t:TimerState,ready:boolean):Alert {
  return {kind:ready?'ready':'rest',day:t.day,timerId:t.id,at:t.end??Date.now(),
    title:ready?'Rest complete':('Rest until '+new Date(t.end!).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'})),body:t.body};
}
