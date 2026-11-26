import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,planAt,template,changeSets,streak,previous,totals,complete,shift,monday} from '../lib/model.ts';
import {rest} from '../lib/plan.ts';
function finish(s:ReturnType<typeof initial>,d:string){
  for(const e of planAt(s,d).exercises) s=changeSets(s,d,e.id,sets=>sets.map(v=>({...v,done:true})));
  return s;
}
test('Friday follows a rest day and a missed training date breaks the streak',()=>{
  let s=initial('2026-11-23');
  s=finish(s,'2026-11-25');
  assert.equal(streak(s,'2026-11-26','workout'),1);
  assert.equal(streak(s,'2026-11-27','workout'),1);
  assert.equal(streak(s,'2026-11-28','workout'),0);
  s=finish(s,'2026-11-27');
  assert.equal(streak(s,'2026-11-28','workout'),2);
  assert.equal(complete(s.sessions['2026-11-27']),true);
});
test('daily habit adherence includes rest days and leaves current day open',()=>{
  const s=initial('2026-11-23');s.checks={'2026-11-25':{creatine:true,protein:true},'2026-11-26':{protein:true}};
  assert.equal(streak(s,'2026-11-27','creatine'),0);
  assert.equal(streak(s,'2026-11-27','protein'),2);
});
test('working set history, previous performance and volume use only actual completions',()=>{
  let s=initial('2026-11-23');
  s=changeSets(s,'2026-11-24','leg-press',sets=>sets.map((v,i)=>({...v,kg:'40',reps:'10',done:i===0})));
  assert.equal(previous(s,'2026-11-27','leg-press')?.sets.length,1);
  assert.equal(previous(s,'2026-11-24','leg-press'),undefined);
  assert.deepEqual(totals(s,'2026-11-23','2026-11-29'),{sets:1,workouts:0,volume:400,groups:{Quads:1}});
  s.changes.push({date:'2026-11-24',plan:rest()});
  assert.equal(planAt(s,'2026-11-24').exercises.length,6);
  assert.equal(template(s,'2026-12-01').exercises.length,0);
  assert.equal(planAt(s,'2026-11-17').name,'Lower A + Abs');
});
test('week navigation handles month and year boundaries',()=>{
  assert.equal(monday('2027-01-03'),'2026-12-28');
  assert.equal(shift('2028-03-01',-1),'2028-02-29');
});
