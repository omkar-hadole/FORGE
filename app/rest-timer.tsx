'use client';

import { useEffect, useState } from 'react';
import { broadcast, device, setTimer } from '../lib/reminders/device';
import type { TimerState } from '../lib/reminders/rules';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

const durations = [60, 90, 120, 180];
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

export function RestTimer({journalKey,date,body}:{journalKey:string;date:string;body:string}) {
  const [timer,setCurrent]=useState<TimerState|null>(null);
  const [now,setNow]=useState(Date.now);
  const [error,setError]=useState('');
  const duration=timer?.duration??90;
  const remaining=timer?.end?Math.max(0,timer.end-now):timer?.remaining??90000;
  const running=!!timer?.end&&remaining>0,finished=remaining===0;
  const paused=!running&&!finished&&remaining<duration*1000;
  useEffect(()=>{
    let alive=true;
    const load=async()=>{
      try{const d=await device(undefined,journalKey);if(alive){setCurrent(d?.key===journalKey&&d.timer?.day===date?d.timer:null);setNow(Date.now())}}
      catch{if(alive)setError('Timer storage is unavailable.')}
    };
    void load();
    const c=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('forge-reminders'):null;
    if(c)c.onmessage=load;
    window.addEventListener('focus',load);
    return ()=>{alive=false;c?.close();window.removeEventListener('focus',load)};
  },[journalKey,date]);
  useEffect(()=>{
    if(!running)return;
    const tick=()=>setNow(Date.now());
    const interval=setInterval(tick,150);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',tick)};
  },[running]);
  async function save(seconds:number,left:number,end:number|null){
    const t={id:crypto.randomUUID(),day:date,body,duration:seconds,remaining:left,end};
    setCurrent(t);setNow(Date.now());setError('');
    try{
      await setTimer(journalKey,t);
    }catch{setError('Could not update the timer notification.');broadcast('forge-reminders')}
  }
  function reset(seconds:number){void save(seconds,seconds*1000,null)}
  function toggle(){
    const left=running?Math.max(0,timer!.end!-Date.now()):remaining||duration*1000;
    void save(duration,left,running?null:Date.now()+left);
  }
  const action = running ? 'Pause' : paused ? 'Resume' : finished ? 'Restart' : 'Start';
  return <section className="rest-timer" aria-label="Rest timer" data-running={running}>
    <div className="rest-dial">
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle className="rest-track" cx="36" cy="36" r="32"/>
        <circle className="rest-arc" cx="36" cy="36" r="32" pathLength="1"
          strokeDasharray="1" strokeDashoffset={1 - Math.min(1,remaining / (duration * 1000))}/>
      </svg>
      <span role="timer" aria-label="Time remaining">{clock(Math.ceil(remaining/1000))}</span>
    </div>
    <div className="rest-content">
      <h3><Timer size={15}/>Rest timer</h3>
      <span className="rest-status" role="status">{finished ? 'Rest complete' : running ? 'Counting down' : paused ? 'Paused' : 'Between sets'}</span>
      <div className="rest-presets" role="group" aria-label="Rest duration">
        {durations.map(seconds => <button key={seconds} type="button" aria-pressed={seconds === duration}
          aria-label={seconds + ' seconds'} onClick={() => {if (seconds !== duration) {reset(seconds);}}}>
          {clock(seconds)}
        </button>)}
      </div>
    </div>
    <div className="rest-actions">
      <button className="primary" type="button" onClick={toggle} aria-label={action + ' timer'}>
        {running ? <Pause size={15}/> : <Play size={15}/>} {action}
      </button>
      <button className="icon-btn rest-reset" type="button" onClick={() => reset(duration)} aria-label="Reset timer"><RotateCcw size={17}/></button>
    </div>
    {running&&<div className="timer-extra"><button onClick={()=>{const end=timer!.end!+30000;void save(duration,end-Date.now(),end)}}>+30 sec</button>
      <button onClick={()=>void save(duration,0,null)}>End rest</button></div>}
    {error&&<p role="status">{error}</p>}
  </section>;
}
