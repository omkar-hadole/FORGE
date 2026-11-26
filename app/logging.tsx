'use client';

import { useState } from 'react';
import { Check, Scale } from 'lucide-react';
import { Disclosure, Modal } from './components';
import { changeSets, format, planAt, previous, setsFor, shift, type State } from '../lib/model';
import { WeightTrend } from './weight-chart';
import type { Update } from '../lib/storage';

type LogProps = {
  s: State;
  date: string;
  now: string;
  update: Update;
  close: () => void;
  confirm: (message: string) => void;
};

const displayDate = (d: string) => format(d, { month: 'short', day: 'numeric' });

export function BodyWeightForm({ s, date, now, update, close, confirm }: LogProps) {
  const [day, setDay] = useState(date > now ? now : date);
  const [kg, setKg] = useState(String(s.bodyWeights?.[day] ?? ''));
  const existing = s.bodyWeights?.[day];
  function save(event: React.FormEvent,dismiss:()=>void) {
    event.preventDefault();
    const value = Number(kg);
    if (!day || day > now || !Number.isFinite(value) || value <= 0) return;
    update(old => ({ ...old, bodyWeights: { ...old.bodyWeights, [day]: value } }));
    confirm(value + ' kg recorded for ' + displayDate(day));
    dismiss();
  }
  return <Modal title="Log body weight" close={close}>
    {dismiss=><form className="form-stack entry-form" onSubmit={event=>save(event,dismiss)}>
      <label>Weigh-in date<input type="date" required max={now} value={day} onChange={ev => {
        const d = ev.target.value;
        setDay(d);
        setKg(String(s.bodyWeights?.[d] ?? ''));
      }}/></label>
      <label>Body weight (kg)<span className="measurement-field">
        <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={kg} placeholder="0.0" onChange={ev => setKg(ev.target.value)} aria-label="Body weight (kg)"/>
        <span aria-hidden="true">kg</span>
      </span></label>
      {existing !== undefined && <p className="muted">Editing your {existing} kg weigh-in for {displayDate(day)}.</p>}
      <button className="primary" type="submit"><Check size={17}/>Save body weight</button>
    </form>}
  </Modal>;
}

function initialTrainingDate(s: State, day: string) {
  for (let offset = 0; offset < 7; offset++) {
    const candidate = shift(day, -offset);
    if (planAt(s, candidate).exercises.length) return candidate;
  }
  return day;
}

export function SetForm({ s, date, now, update, close, confirm }: LogProps) {
  const [day, setDay] = useState(() => initialTrainingDate(s, date > now ? now : date));
  const plan = day ? planAt(s, day) : null;
  const exercises = plan?.exercises ?? [];
  const [exerciseId, setExerciseId] = useState('');
  const exercise = exercises.find(e => e.id === exerciseId) ?? exercises.find(e => setsFor(s.sessions[day], e).some(set => !set.done)) ?? exercises[0];
  return <Modal title="Log a set" close={close}>{dismiss=><div className="form-stack">
    <label>Workout date<input type="date" required value={day} max={now} onChange={ev => {setDay(ev.target.value); setExerciseId('');}}/></label>
    {!day || day > now ? <p>Select today or an earlier date.</p> : exercise && plan ? <>
      <p className="date-note">{format(day, {weekday:'long'})} · {plan.name}</p>
      <label>Exercise<select value={exercise.id} onChange={ev => setExerciseId(ev.target.value)}>{exercises.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
      <SetFields key={day + exercise.id} s={s} day={day} id={exercise.id} update={update} confirm={confirm} close={dismiss}/>
    </> : <p className="plan-note">This is a rest day. Choose a training date to log a set.</p>}
  </div>}</Modal>;
}

function SetFields({ s, day, id, update, confirm, close }: Pick<LogProps,'s'|'update'|'confirm'|'close'> & {day:string;id:string}) {
  const e = planAt(s,day).exercises.find(e => e.id === id)!;
  const sets = setsFor(s.sessions[day],e);
  const [index, setIndex] = useState(Math.max(0, sets.findIndex(v => !v.done)));
  const [kg, setKg] = useState(sets[index].kg);
  const [reps, setReps] = useState(sets[index].reps);
  const last = previous(s,day,id);
  const reference = last?.sets[index] ?? last?.sets[0];
  function submit(event: React.FormEvent) {
    event.preventDefault();
    update(old => changeSets(old, day, id, rows => rows.map((row,i) => i === index ? {kg,reps,done:true} : row)));
    confirm('Set ' + (index+1) + ' logged · ' + displayDate(day));
    close();
  }
  return <form className="form-stack" onSubmit={submit}>
    <label>Set<select value={index} onChange={ev => {
      const i = Number(ev.target.value);
      setIndex(i); setKg(sets[i].kg); setReps(sets[i].reps);
    }}>{sets.map((v,i) => <option key={i} value={i}>Set {i+1} of {sets.length}{v.done?' · Logged':''}</option>)}</select></label>
    <div className="form-pair"><label>Lifting weight (kg)<input type="number" min="0" max="9999" step="any" inputMode="decimal" value={kg} placeholder="Optional" onChange={ev => setKg(ev.target.value)}/></label>
      <label>Reps<input required type="number" min="1" max="999" step="1" inputMode="numeric" value={reps} placeholder={e.reps} onChange={ev => setReps(ev.target.value)}/></label></div>
    {reference?.reps && <p className="muted">Previous · {reference.kg ? reference.kg+' kg × ' : ''}{reference.reps} reps on {displayDate(last!.date)}</p>}
    <button className="primary"><Check size={17}/>Save completed set</button>
  </form>;
}

export function WeightPanel({s,date,log}:{s:State;date:string;log:()=>void}) {
  const entries = Object.entries(s.bodyWeights ?? {}).filter(([day]) => day<=date).sort(([a],[b])=>a.localeCompare(b));
  return <section className="panel weigh-panel">
    <div className="section-head"><h2>Body weight</h2><button className="quiet-btn" onClick={log}><Scale size={16}/>Log body weight</button></div>
    {entries.length ? <>
      <WeightTrend {...{entries,date}}/>
      <Disclosure className="weight-history" label={<>Weigh-in history <small>{entries.length}</small></>}>
        {[...entries].reverse().map(([d,kg])=><div className="stat-row" key={d}><span>{format(d,{day:'numeric',month:'short',year:'numeric'})}</span><b>{kg} kg</b></div>)}
      </Disclosure>
    </> : <p className="empty">Add your first weigh-in to start your weight history.</p>}
  </section>;
}
