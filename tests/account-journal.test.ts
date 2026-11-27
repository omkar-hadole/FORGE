import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJournal, mergeJournal, sameValue } from '../lib/account-journal.ts';
import { changeSets, initial, streak } from '../lib/model.ts';
import { demoJournal } from '../lib/demo.ts';

const day='2026-11-27';

test('existing signed-in records survive the Supabase JSON round trip and still calculate streaks',()=>{
  const local=demoJournal(day);
  const read=parseJournal(JSON.parse(JSON.stringify(local)));
  assert.ok(sameValue(local,read));
  assert.equal(streak(read,day,'creatine'),streak(local,day,'creatine'));
  assert.ok(streak(read,day,'protein')>0);
});

test('dated check-ins and sets from different devices combine without overwriting each other',()=>{
  const base=initial(day);
  const local=changeSets(base,day,'leg-press',sets=>sets.map((set,i)=>i===0?{...set,kg:'90',reps:'10',done:true}:set));
  const remote=changeSets(base,day,'leg-press',sets=>sets.map((set,i)=>i===1?{...set,kg:'85',reps:'12',done:true}:set));
  local.checks={[day]:{creatine:true}};
  remote.checks={[day]:{protein:true}};
  const result=mergeJournal(base,local,remote);
  assert.deepEqual(result.checks[day],{creatine:true,protein:true});
  assert.deepEqual(result.sessions[day].sets['leg-press'].slice(0,2),[
    {kg:'90',reps:'10',done:true},{kg:'85',reps:'12',done:true},
  ]);
});

test('a newer local weigh-in is retained when a delayed save completes',()=>{
  const base=initial(day);
  const local={...base,bodyWeights:{[day]:72}};
  const result=mergeJournal(base,local,{...base,bodyWeights:{[day]:73,'2026-11-26':74}});
  assert.deepEqual(result.bodyWeights,{[day]:72,'2026-11-26':74});
});

test('malformed cloud sessions are rejected before being written to device storage',()=>{
  const journal=demoJournal(day);
  journal.sessions[day].sets['leg-press']=[];
  assert.throws(()=>parseJournal(journal),/cannot be read/);
});
