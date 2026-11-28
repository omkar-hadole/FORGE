import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync,rmSync } from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {initial} from '../lib/model.ts';
import {defaults,reminderPlan,type Alert} from '../lib/reminders/rules.ts';
import {nextAlert} from '../lib/reminders/schedule.ts';
import {applyCommand,dispatch,publicKey} from '../lib/reminders/server.ts';

function plan(){
  return {...reminderPlan(initial('2026-11-26'),defaults),zone:'Asia/Kolkata'};
}
test('scheduled training skips rest days and logged sessions in local time',()=>{
  const c=plan(); c.skip={day:'2026-11-27',gym:true,weight:false,creatine:false,protein:false};
  const a=nextAlert('gym',c,Date.parse('2026-11-26T00:00:00Z'))!;
  assert.equal(a.day,'2026-11-28');
  assert.equal(new Date(a.at).toISOString(),'2026-11-28T12:30:00.000Z');
});
test('weigh-ins respect weekdays and DST, checked habits skip the day',()=>{
  const c=plan();c.zone='America/New_York';c.prefs={...defaults,days:[1]};
  const a=nextAlert('weight',c,Date.parse('2026-03-07T18:00:00Z'))!;
  assert.equal(new Date(a.at).toISOString(),'2026-03-09T11:30:00.000Z');
  c.skip={day:'2026-03-09',creatine:true,protein:false,gym:false,weight:false};
  assert.equal(nextAlert('creatine',c,Date.parse('2026-03-09T08:00:00Z'))?.day,'2026-03-10');
  c.prefs.protein='';assert.equal(nextAlert('protein',c,Date.now()),undefined);
});
test('durable queue claims each timer once, honours cancellation, snoozes and expired subscriptions',async t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'forge-reminders-test-'));
  process.env.FORGE_PUSH_DIR=dir;
  t.after(()=>{delete process.env.FORGE_PUSH_DIR;rmSync(dir,{recursive:true,force:true})});
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-27T03:29:59Z')});
  const token=crypto.randomUUID()+crypto.randomUUID(),subscription={endpoint:'https://fcm.googleapis.com/test',keys:{auth:'x',p256dh:'y'}};
  const config=plan(); config.skip={day:'2026-11-27',creatine:false,protein:false,gym:false,weight:false};
  const sent:Alert[]=[];
  const send=async (_s:unknown,payload:unknown)=>{sent.push(JSON.parse(String(payload)));return {statusCode:201,body:'',headers:{}}};
  let sequence=0;
  await applyCommand(token,{op:'enable',subscription,config});
  const alert={kind:'ready' as const,title:'Rest complete' as const,body:'Leg press',day:'2026-11-27',at:Date.now()+500,timerId:crypto.randomUUID()};
  await applyCommand(token,{op:'timer',sequence:++sequence,alert});
  t.mock.timers.tick(600);
  await Promise.all([dispatch(send),dispatch(send)]);
  assert.deepEqual(sent.map(a=>a.kind),['ready']);
  t.mock.timers.tick(500);await dispatch(send);
  const habit=sent[1];assert.equal(habit.kind,'creatine');
  await applyCommand(token,{op:'later',kind:'creatine',day:habit.day,at:habit.at});
  t.mock.timers.tick(900001);await dispatch(send);
  assert.equal(sent[2].kind,'creatine');
  await applyCommand(token,{op:'timer',sequence:++sequence,alert:{...alert,at:Date.now()+100}});
  await applyCommand(token,{op:'timer',sequence:++sequence,alert:null});
  await applyCommand(token,{op:'timer',sequence:sequence-1,alert:{...alert,at:Date.now()+100}});
  t.mock.timers.tick(101);await dispatch(send);assert.equal(sent.length,3);
  await applyCommand(token,{op:'timer',sequence:++sequence,alert:{...alert,at:Date.now()+100}});
  t.mock.timers.tick(101);
  await dispatch(async()=>{throw Error('offline')});
  await dispatch(send);assert.equal(sent.length,3);
  t.mock.timers.tick(15000);await dispatch(send);assert.equal(sent.length,4);
  await applyCommand(token,{op:'timer',sequence:++sequence,alert:{...alert,at:Date.now()+100}});t.mock.timers.tick(101);
  await dispatch(async()=>{throw Object.assign(Error('expired'),{statusCode:410})});
  await assert.rejects(applyCommand(token,{op:'configure',config}));
  assert.equal(publicKey(),publicKey());
});
