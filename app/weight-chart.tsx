'use client';

import { useId, useState, type PointerEvent } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { daysBetween, format, shift } from '../lib/model';

export type WeighIn = [day: string, kg: number];
const shortDate = (day: string) => format(day, {month:'short',day:'numeric'});
const percent = (fraction: number) => `${fraction * 100}%`;

function chartScale(values: number[]) {
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const increment = Math.max((maximum-minimum)/3,0.1);
  const base = 10 ** Math.floor(Math.log10(increment));
  const step = ([1,2,5,10].find(n => n*base>=increment) ?? 10)*base;
  const floor = Math.max(0, Math.floor(minimum/step - 0.2));
  const ceiling = Math.ceil(maximum/step + 0.2);
  return {
    marks: Array.from({length:ceiling-floor+1}, (_,i) => +((ceiling-i)*step).toFixed(4)),
    y: (kg:number) => (ceiling - kg/step)/(ceiling-floor),
  };
}

export function WeightTrend({entries, date}:{entries:WeighIn[];date:string}) {
  const [range,setRange] = useState('all');
  const [selectedDate,setSelectedDate] = useState<string|null>(null);
  const gradientId = useId();
  const start = range==='all' ? entries[0][0] : shift(date,1-Number(range));
  const visible = entries.filter(([day]) => day>=start);
  const first = visible[0];
  const last = visible.at(-1);
  const change = first && last && visible.length>1 ? +(last[1]-first[1]).toFixed(2) : null;
  const Direction = change===null || change===0 ? Minus : change>0 ? ArrowUpRight : ArrowDownRight;

  return <div className="weight-trend">
    <div className="section-head">
      <div><h3>Weight trend</h3>{change!==null&&<p className="weight-change"><Direction size={15}/>
        {change===0?'No change':`${change>0?'+':''}${change} kg`} <span>in this period</span></p>}</div>
      <div role="group" aria-label="Weight chart period" className="chart-period">
        {[['30','30D','30 days'],['90','90D','90 days'],['all','All','All time']].map(([value,label,name]) =>
          <button key={value} type="button" aria-label={name} aria-pressed={range===value}
            onClick={()=>{setRange(value);setSelectedDate(null)}}>{label}</button>)}
      </div>
    </div>
    {first && last ? <WeightPlot {...{visible,first,last,gradientId,selectedDate,setSelectedDate}}/> :
      <p className="empty">No weigh-ins in this period.</p>}
  </div>;
}

function WeightPlot({visible,first,last,gradientId,selectedDate,setSelectedDate}:{
  visible:WeighIn[];first:WeighIn;last:WeighIn;gradientId:string;
  selectedDate:string|null;setSelectedDate:(date:string|null)=>void;
}) {
  const elapsed = daysBetween(first[0],last[0]);
  const {marks,y} = chartScale(visible.map(([,kg])=>kg));
  const points = visible.map(([day,kg])=>({
    day,kg,x:elapsed ? daysBetween(first[0],day)/elapsed : 0.5,y:y(kg)
  }));
  const found = points.findIndex(p=>p.day===selectedDate);
  const index = found<0 ? points.length-1 : found;
  const point = points[index];
  const isLatest = index===points.length-1;
  const path = points.map(({x,y},i)=>`${i===0?'M':'L'} ${x*1000} ${y*200}`).join(' ');
  const dates = elapsed>6 ?
    [first[0],shift(first[0],Math.round(elapsed/2)),last[0]] : elapsed ? [first[0],last[0]] : [first[0]];

  function inspect(event:PointerEvent<HTMLDivElement>) {
    if (points.length<2) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX-bounds.left)/bounds.width;
    const nearest = points.reduce((best,p)=>Math.abs(p.x-position)<Math.abs(best.x-position)?p:best);
    setSelectedDate(nearest.day);
  }

  return <figure className="weight-figure">
    <div className="chart-readout">
      <div><b>{point.kg}</b> <span>kg</span></div>
      <div><time dateTime={point.day}>{format(point.day,{month:'short',day:'numeric',year:'numeric'})}</time>
        <small>{isLatest?'Latest in this period':'Selected weigh-in'}</small></div>
    </div>
    <div className="chart-layout">
      <div className="chart-axis" aria-hidden="true">
        {marks.map((mark,i)=><span key={mark} style={{top:percent(i/(marks.length-1))}}>{mark}</span>)}
      </div>
      <div className="chart-plot"
        role={points.length>1?'slider':'img'} tabIndex={points.length>1?0:undefined}
        aria-label={points.length>1?'Explore recorded weights':`${point.kg} kilograms on ${shortDate(point.day)}`}
        aria-valuemin={points.length>1?1:undefined} aria-valuemax={points.length>1?points.length:undefined}
        aria-valuenow={points.length>1?index+1:undefined} aria-valuetext={points.length>1?`${point.kg} kilograms on ${shortDate(point.day)}`:undefined}
        onPointerDown={inspect} onPointerMove={inspect}
        onKeyDown={event=>{
          const keys: Record<string,number> = {ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:points.length-1};
          if (!Object.hasOwn(keys,event.key)) return;
          event.preventDefault();
          setSelectedDate(points[Math.max(0,Math.min(points.length-1,keys[event.key]))].day);
        }}>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".26"/>
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".015"/>
          </linearGradient></defs>
          {marks.map((mark,i)=><line key={mark} x1="0" x2="1000" y1={i/(marks.length-1)*200} y2={i/(marks.length-1)*200}/>)}
          {points.length>1&&<g key={path}>
            <path className="chart-area" d={`${path} L 1000 200 L 0 200 Z`} fill={`url(#${gradientId})`}/>
            <path className="chart-line" d={path} pathLength="1"/>
          </g>}
        </svg>
        <span aria-hidden="true" className="chart-guide" style={{left:percent(point.x)}}/>
        {points.length<=30&&points.map(p=><span key={p.day} aria-hidden="true" className="chart-point" style={{left:percent(p.x),top:percent(p.y)}}/>)}
        <span aria-hidden="true" className="chart-point chart-point-active" style={{left:percent(point.x),top:percent(point.y)}}/>
      </div>
      <div className="chart-dates" aria-hidden="true">
        {dates.map(day=><span key={day} data-edge={elapsed ? day===first[0]?'start':day===last[0]?'end':undefined : undefined} style={{left:percent(elapsed?daysBetween(first[0],day)/elapsed:0.5)}}>{shortDate(day)}</span>)}
      </div>
    </div>
    <figcaption className="weight-caption muted">{points.length===1?'Add another weigh-in to see the trend.':'Select a point to see its weigh-in.'}</figcaption>
  </figure>;
}
