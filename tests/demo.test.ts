import test from 'node:test';
import assert from 'node:assert/strict';
import { demoDate, demoJournal } from '../lib/demo.ts';
import { changeSets, complete, initial, monday, planAt, previous, shift, totals } from '../lib/model.ts';

test('six weeks of sample data follow the weekly plan and drive the real reports',()=>{
  for(const today of ['2026-11-26','2027-01-01','2028-02-29']){
    const sample=demoJournal(today);
    assert.equal(sample.start,shift(today,-41));
    assert.equal(Object.keys(sample.checks).length,42);
    assert.ok(sample.bodyWeights?.[today]);
    assert.ok(Object.entries(sample.sessions).every(([d,s])=>d<=today && s.plan.exercises.length && (d===today || complete(s))));
    const end=shift(monday(today),-1);
    const report=totals(sample,shift(end,-6),end);
    assert.ok(report.workouts>=4 && report.volume>0 && report.sets>0);
    assert.ok(previous(sample,today,'leg-press')?.sets[0].reps);
    assert.equal(!!sample.sessions[today],!!planAt(sample,today).exercises.length);
    assert.ok(!complete(sample.sessions[today]));
  }
});

test('opening and editing a sample leaves the default plan and personal journal intact',()=>{
  const personal=initial('2026-11-26');
  const sample=demoJournal('2026-11-26');
  sample.sessions['2026-11-25'].plan.exercises[0].name='Edited sample';
  assert.equal(planAt(personal,'2026-11-25').exercises[0].name,'Seated cable row');
  assert.deepEqual(personal.sessions,{});
  assert.deepEqual(personal.checks,{});
  assert.equal(personal.bodyWeights,undefined);
});


test('Thursday rest-day demo opens a loggable Friday workout',()=>{
  const friday=demoDate('2026-11-26');
  assert.equal(friday,'2026-11-27');
  assert.equal(demoDate(friday),friday);
  const demo=demoJournal(friday);
  assert.equal(planAt(demo,friday).name,'Lower B + Cable Abs');
  const logged=changeSets(demo,friday,'leg-press',sets=>sets.map((set,i)=>
    i===1 ? {kg:'80',reps:'12',done:true} : set
  ));
  assert.deepEqual(logged.sessions[friday].sets['leg-press'][1],{kg:'80',reps:'12',done:true});
});
