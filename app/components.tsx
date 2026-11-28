'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { X, Plus, Trash2, Check, Pencil, ChevronDown, Dumbbell, Images, ArrowUpRight } from 'lucide-react';
import { type State, type Session, type SetLog, format, template, setsFor, previous, exerciseDone, changeSets } from '../lib/model';
import { type Exercise, type Plan, rest } from '../lib/plan';
import { exerciseReference } from '../lib/exercise-references';
import { RestTimer } from './rest-timer';
import type { Update } from '../lib/storage';

export function Modal({title,close,children}:{
  title:string; close:()=>void; children:React.ReactNode | ((dismiss:()=>void)=>React.ReactNode);
}){
  const dialog = useRef<HTMLDialogElement>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing,setClosing] = useState(false);
  useEffect(()=>{
    const element = dialog.current;
    element?.showModal();
    return ()=>{
      if (timeout.current!==null) clearTimeout(timeout.current);
      element?.close();
    };
  },[]);
  function finish(){
    if (timeout.current!==null) clearTimeout(timeout.current);
    dialog.current?.close();
    close();
  }
  function dismiss(){
    if (timeout.current!==null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
    setClosing(true);
    timeout.current=setTimeout(finish,200);
  }
  return <dialog ref={dialog} aria-label={title} data-closing={closing || undefined}
    onCancel={event=>{event.preventDefault();dismiss()}}
    onSubmitCapture={event=>{if (timeout.current!==null){event.preventDefault();event.stopPropagation()}}}
    onClick={event=>{if (event.target===dialog.current) dismiss()}}
    onAnimationEnd={event=>{if (event.target===dialog.current && event.animationName==='dialog-out') finish()}}>
    <div className="modal-body">
      <div className="section-head"><h2>{title}</h2><button aria-label="Close dialog" className="icon-btn" onClick={dismiss}><X size={18}/></button></div>
      {typeof children==='function'?children(dismiss):children}
    </div>
  </dialog>;
}

function DisclosureBody({id,open,children}:{id:string;open:boolean;children:React.ReactNode}){
  return <div id={id} className="disclosure-body" data-expanded={open} inert={!open}>
    <div>{children}</div>
  </div>;
}

export function Disclosure({className,label,children}:{className?:string;label:React.ReactNode;children:React.ReactNode}){
  const [open,setOpen]=useState(false);
  const id=useId();
  return <div className={className}>
    <button type="button" className="disclosure-trigger" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      <span>{label}</span><ChevronDown size={16}/>
    </button>
    <DisclosureBody {...{id,open}}>{children}</DisclosureBody>
  </div>;
}

export function PlanEditor({s,date,update,close}:{s:State;date:string;update:Update;close:()=>void}){
  const original=template(s,date);
  const [plan,setPlan]=useState<Plan>(()=>structuredClone(original));
  const [isRest,setRest]=useState(!original.exercises.length);
  const [message,setMessage]=useState('');
  const edit=(i:number,patch:Partial<Exercise>)=>setPlan(p=>({...p,exercises:p.exercises.map((e,k)=>k===i?{...e,...patch}:e)}));
  function submit(event:React.FormEvent,dismiss:()=>void){
    event.preventDefault();
    if(!isRest && (!plan.exercises.length || !plan.name.trim() || plan.exercises.some(e=>!e.name.trim() || !e.reps.trim()))){setMessage('Enter a session name and at least one exercise with a rep target.');return;}
    const result=isRest?rest():{...plan,name:plan.name.trim(),exercises:plan.exercises.map(e=>{
      const old=original.exercises.find(o=>o.id===e.id);
      return {...e,name:e.name.trim(), id:old && old.name!==e.name.trim()?crypto.randomUUID():e.id};
    })};
    update(old=>({...old,changes:[...old.changes.filter(c=>c.date!==date),{date,plan:result}]}));dismiss();
  }
  return <Modal title="Edit weekly plan" close={close}>{dismiss=><form onSubmit={event=>submit(event,dismiss)} className="form-stack">
    <p className="muted">Applies to {format(date,{weekday:'long'})}s from {format(date,{month:'short',day:'numeric',year:'numeric'})}. Sessions you have already logged keep their original exercises.</p>
    <label className="check-label"><input type="checkbox" checked={isRest} onChange={ev=>setRest(ev.target.checked)}/> Scheduled rest day</label>
    {!isRest&&<><label>Session name<input required maxLength={80} value={plan.name==='Rest day'?'':plan.name} onChange={e=>setPlan({...plan,name:e.target.value})}/></label>
    <div className="form-pair"><label>Start time<input type="time" required value={plan.time} onChange={e=>setPlan({...plan,time:e.target.value})}/></label><label>Minutes<input type="number" min="1" max="600" required value={plan.minutes||''} onChange={e=>setPlan({...plan,minutes:Number(e.target.value)})}/></label></div>
    {plan.exercises.map((e,i)=><fieldset key={e.id}><div className="section-head"><strong>Exercise {i+1}</strong><button type="button" className="icon-btn" aria-label={'Remove '+e.name} onClick={()=>setPlan({...plan,exercises:plan.exercises.filter((_,k)=>k!==i)})}><Trash2 size={16}/></button></div>
    <label>Name<input required maxLength={100} value={e.name} onChange={a=>edit(i,{name:a.target.value})}/></label>
    <div className="form-pair"><label>Sets<input required type="number" min="1" max="30" value={e.sets||''} onChange={a=>edit(i,{sets:Number(a.target.value)})}/></label><label>Target reps<input required maxLength={24} value={e.reps} onChange={a=>edit(i,{reps:a.target.value})}/></label></div>
    <label>Muscle group<input required maxLength={40} value={e.group} onChange={a=>edit(i,{group:a.target.value})}/></label></fieldset>)}
    <button className="quiet-btn" type="button" onClick={()=>setPlan({...plan,exercises:[...plan.exercises,{id:crypto.randomUUID(),name:'',group:'Other',sets:3,reps:'8–12'}]})}><Plus size={16}/>Add exercise</button></>}
    {message&&<p role="alert">{message}</p>}<button className="primary" type="submit">Save weekly plan <Check size={17}/></button></form>}</Modal>;
}

function ExerciseReferenceButton({exercise}:{exercise:Exercise}){
  const [open,setOpen] = useState(false);
  const reference = exerciseReference(exercise);
  return <div className="exercise-reference">
    <button type="button" className="quiet-btn" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Images size={16}/>See exercise <ArrowUpRight size={14}/>
    </button>
    {open&&<Modal title={exercise.name} close={()=>setOpen(false)}>
      {reference ? <>
        {reference.variant&&<p className="muted reference-note">{reference.variant}</p>}
        <div className="reference-photos">
          {[0,1].map(i=><figure key={i}>
            <img src={`/exercises/${reference.photos}/${i}.webp`} alt={reference.descriptions?.[i] ?? `${exercise.name}, reference position ${i+1}`}/>
            <figcaption>Position {i+1}</figcaption>
          </figure>)}
        </div>
        {reference.source&&<a className="reference-link" href={reference.source} target="_blank" rel="noreferrer">See the machine version <ArrowUpRight size={14}/></a>}
        <a className="reference-credit" href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer">Photos from Free Exercise DB <ArrowUpRight size={12}/></a>
      </> : <p className="muted">No reference photo is available for this custom exercise.</p>}
      {exercise.note&&<p className="plan-note">{exercise.note}</p>}
    </Modal>}
  </div>;
}

export function ExerciseLog({s,date,e,session,update,future,open,toggle}:{s:State;date:string;e:Exercise;session?:Session;update:Update;future:boolean;open:boolean;toggle:()=>void}){
  const bodyId = useId();
  const sets=setsFor(session,e), done=exerciseDone(session,e), prior=previous(s,date,e.id);
  const recorded = prior?.sets.filter(set => Number(set.reps) > 0) ?? [];
  const best = recorded.reduce<SetLog | undefined>((top,set) =>
    !top || Number(set.kg) > Number(top.kg) ||
    (Number(set.kg) === Number(top.kg) && Number(set.reps) > Number(top.reps)) ? set : top, undefined);
  const setLabel = (set: SetLog) => set.kg ? set.kg+' kg × '+set.reps+' reps' : set.reps+' reps';
  function patch(i:number,value:Partial<SetLog>){
    update(s=>changeSets(s,date,e.id,sets=>sets.map((v,k)=>i===k?{...v,...value}:v)));
  }
  return <article className={'exercise '+(done?'finished':'')}><div className="exercise-heading">
    <button className={'check '+(done?'on':'')} disabled={future} aria-label={'Complete '+e.name} aria-pressed={done} onClick={()=>update(s=>changeSets(s,date,e.id,sets=>sets.map(v=>({...v,done:!done}))))}>{done?<Check size={16}/>:null}</button>
    <button className="disclose" aria-expanded={open} aria-controls={bodyId} onClick={toggle}><span><strong>{e.name}</strong><small>{e.group} · {e.sets} sets × {e.reps} reps</small></span><ChevronDown size={18}/></button></div>
    <DisclosureBody id={bodyId} open={open}><div className="set-body">{e.note&&<p className="muted">{e.note}</p>}
    {prior ? <div className="previous-result">
      <div className="previous-head"><span>Last session</span><time dateTime={prior.date}>{format(prior.date,{month:'short',day:'numeric'})}</time></div>
      <strong>{best ? setLabel(best) : 'Completed'}</strong>{best && <small>Best set</small>}
      {recorded.length > 1 && <Disclosure label={`View all ${recorded.length} recorded sets`}>
        <ul>{recorded.map((set,i)=><li key={i}>{setLabel(set)}</li>)}</ul>
      </Disclosure>}
    </div> : <p className="previous">No earlier sets logged</p>}
    <div className="set-grid"><span>SET</span><span>Weight (kg)</span><span>REPS</span><span>DONE</span></div>
    {sets.map((set,i)=><div className="set-grid set-row" key={i}><strong>{String(i+1).padStart(2,'0')}</strong>
      <input type="number" aria-label={e.name+' set '+(i+1)+' weight'} inputMode="decimal" min="0" max="9999" step="any" placeholder="—" disabled={future} value={set.kg} onChange={ev=>{const kg=ev.target.value;if(kg==='' || (+kg>=0 && +kg<=9999))patch(i,{kg})}}/>
      <input type="number" aria-label={e.name+' set '+(i+1)+' reps'} inputMode="numeric" min="1" max="999" placeholder="—" disabled={future} value={set.reps} onChange={ev=>{const reps=ev.target.value;if(reps==='' || (/^\d+$/.test(reps)&&+reps>0&&+reps<=999))patch(i,{reps})}}/>
      <button className={'check '+(set.done?'on':'')} aria-label={'Mark '+e.name+' set '+(i+1)+' done'} disabled={future} aria-pressed={set.done} onClick={()=>patch(i,{done:!set.done})}>{set.done&&<Check size={16}/>}</button>
    </div>)}<ExerciseReferenceButton exercise={e}/></div></DisclosureBody></article>;
}
export function Workout({s,date,plan,update,future,edit,logSet,journalKey}:{journalKey:string;s:State;date:string;plan:Plan;update:Update;future:boolean;edit:()=>void;logSet:()=>void}){
  const session=s.sessions[date], total=plan.exercises.length, count=plan.exercises.filter(e=>exerciseDone(session,e)).length;
  const next=plan.exercises.find(e=>!exerciseDone(session,e));
  const nextSets=next?setsFor(session,next):[];
  const timerBody=next?next.name+' · Set '+(nextSets.findIndex(set=>!set.done)+1)+' of '+nextSets.length:'Workout complete';
  return <section className="panel workout-panel"><div className="section-head"><div className="kicker"><Dumbbell size={15}/>Session plan</div><button onClick={edit} className="quiet-btn"><Pencil size={14}/>Edit plan</button></div>
    <h2 className="large">{plan.name}</h2><p className="muted">{total?total+' exercises · '+plan.minutes+' min · '+count+'/'+total+' complete':'Scheduled rest. Your workout streak carries over.'}</p>
    {!future&&<button className="primary log-set" onClick={logSet}><Plus size={17}/>{total?'Log a set':'Log a previous set'}</button>}
    {plan.note&&<p className="plan-note">{plan.note}</p>}{future&&total>0&&<p className="plan-note">Preview · Logging opens on the session date.</p>}
    {total>0&&<><progress max={total} value={count} aria-label="Workout completion"/>{!future&&<RestTimer key={date} journalKey={journalKey} date={date} body={timerBody}/>}
    <ExerciseList key={date} {...{s,date,plan,session,update,future}}/></>}</section>;
}


function ExerciseList({s,date,plan,session,update,future}:{s:State;date:string;plan:Plan;session?:Session;update:Update;future:boolean}){
  const [selected,setSelected]=useState<string|null>(plan.exercises.find(e=>!exerciseDone(session,e))?.id ?? plan.exercises[0]?.id ?? null);
  return <div className="exercise-list">{plan.exercises.map(e=><ExerciseLog
    key={e.id} {...{s,date,e,session,update,future}} open={selected===e.id}
    toggle={()=>setSelected(current=>current===e.id?null:e.id)}
  />)}</div>;
}
