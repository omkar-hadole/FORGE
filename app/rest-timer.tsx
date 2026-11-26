'use client';

import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

const durations = [60, 90, 120, 180];
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

export function RestTimer() {
  const [duration, setDuration] = useState(90);
  const [remaining, setRemaining] = useState(90_000);
  const [deadline, setDeadline] = useState<number | null>(null);
  const running = deadline !== null;
  const finished = remaining === 0;
  const paused = !running && !finished && remaining < duration * 1000;

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemaining(left);
      if (left === 0) setDeadline(null);
    };
    const interval = window.setInterval(tick, 100);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);

  function reset(seconds: number) {
    setDeadline(null);
    setRemaining(seconds * 1000);
  }

  function toggle() {
    if (deadline !== null) {
      setRemaining(Math.max(0, deadline - Date.now()));
      setDeadline(null);
      return;
    }
    const next = remaining || duration * 1000;
    setRemaining(next);
    setDeadline(Date.now() + next);
  }

  const action = running ? 'Pause' : paused ? 'Resume' : finished ? 'Restart' : 'Start';
  return <section className="rest-timer" aria-label="Rest timer" data-running={running}>
    <div className="rest-dial">
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle className="rest-track" cx="36" cy="36" r="32"/>
        <circle className="rest-arc" cx="36" cy="36" r="32" pathLength="1"
          strokeDasharray="1" strokeDashoffset={1 - remaining / (duration * 1000)}/>
      </svg>
      <span role="timer" aria-label="Time remaining">{clock(Math.ceil(remaining/1000))}</span>
    </div>
    <div className="rest-content">
      <h3><Timer size={15}/>Rest timer</h3>
      <span className="rest-status" role="status">{finished ? 'Rest complete' : running ? 'Counting down' : paused ? 'Paused' : 'Between sets'}</span>
      <div className="rest-presets" role="group" aria-label="Rest duration">
        {durations.map(seconds => <button key={seconds} type="button" aria-pressed={seconds === duration}
          aria-label={seconds + ' seconds'} onClick={() => {if (seconds !== duration) {setDuration(seconds); reset(seconds);}}}>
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
  </section>;
}
