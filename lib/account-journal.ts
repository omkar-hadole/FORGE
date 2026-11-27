import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { blankSet, initial, type Session, type SetLog, type State } from './model.ts';

const date = z.iso.date();
const id = z.string().regex(/^[a-z0-9-]+$/i).refine(value=>!Object.hasOwn(Object.prototype,value));
const name = z.string().trim().min(1);
const exercise = z.object({
  id, name, sets:z.int().min(1).max(30), reps:name, group:z.string(), note:z.string().optional(),
});
const plan = z.object({
  name,time:z.string(),minutes:z.int().nonnegative(),exercises:z.array(exercise),note:z.string().optional(),
});
const numberText = z.string().refine(value=>value===''||(Number.isFinite(Number(value))&&Number(value)>=0));
const set = z.object({kg:numberText,reps:numberText,done:z.boolean()});
const session = z.object({plan,sets:z.record(id,z.array(set))}).refine(entry=>{
  const counts=new Map(entry.plan.exercises.map(exercise=>[exercise.id,exercise.sets]));
  return Object.entries(entry.sets).every(([id,sets])=>counts.get(id)===sets.length);
});
const journalSchema = z.object({
  version:z.literal(1),start:date,theme:z.enum(['dark','light']),
  bodyWeights:z.record(date,z.number().positive()).optional(),
  changes:z.array(z.object({date,plan})),sessions:z.record(date,session),
  habits:z.array(z.object({id,name,since:date})),checks:z.record(date,z.record(id,z.boolean())),
});

export function parseJournal(value:unknown):State {
  const result=journalSchema.safeParse(value);
  if (!result.success) throw new Error('This Supabase journal cannot be read by this version of FORGE.');
  return result.data;
}

export function sameValue(left:unknown,right:unknown):boolean {
  if (left===right) return true;
  if (Array.isArray(left)&&Array.isArray(right)) return left.length===right.length&&left.every((value,i)=>sameValue(value,right[i]));
  if (!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)||Array.isArray(right)) return false;
  const entries=Object.entries(left).filter(([,value])=>value!==undefined);
  const record=right as Record<string,unknown>;
  return entries.length===Object.values(record).filter(value=>value!==undefined).length&&
    entries.every(([key,value])=>Object.hasOwn(record,key)&&sameValue(value,record[key]));
}

const choose=<T>(base:T|undefined,local:T,remote:T)=>sameValue(base,local)?remote:local;
type Merge<T>=(base:T|undefined,local:T,remote:T)=>T;

function mergeRecords<T>(base:Record<string,T>={},local:Record<string,T>={},remote:Record<string,T>={},both:Merge<T>=choose) {
  const keys=new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)]);
  const result:[string,T][]=[];
  for (const key of keys) {
    const previous=Object.hasOwn(base,key)?base[key]:undefined;
    const left=Object.hasOwn(local,key)?local[key]:undefined;
    const right=Object.hasOwn(remote,key)?remote[key]:undefined;
    if (sameValue(previous,left)) {
      if (right!==undefined) result.push([key,right]);
    } else if (left!==undefined) result.push([key,right===undefined?left:both(previous,left,right)]);
  }
  return Object.fromEntries(result);
}

function mergeSets(base:SetLog[]|undefined,local:SetLog[],remote:SetLog[]) {
  return local.map((left,i)=>{
    const previous=base?.[i]??blankSet(), right=remote[i]??blankSet();
    return {kg:choose(previous.kg,left.kg,right.kg),reps:choose(previous.reps,left.reps,right.reps),done:choose(previous.done,left.done,right.done)};
  });
}

function mergeSession(base:Session|undefined,local:Session,remote:Session):Session {
  if (!sameValue(local.plan,remote.plan)) return choose(base,local,remote);
  return {plan:local.plan,sets:mergeRecords(base?.sets,local.sets,remote.sets,mergeSets)};
}

const keyed=<T>(list:T[],key:(value:T)=>string)=>Object.fromEntries(list.map(value=>[key(value),value]));

export function mergeJournal(base:State|undefined,local:State,remote:State):State {
  const prior=base??initial(local.start);
  return {
    ...local,
    start:base?choose(base.start,local.start,remote.start):[local.start,remote.start].sort()[0],
    theme:choose(prior.theme,local.theme,remote.theme),
    bodyWeights:mergeRecords(prior.bodyWeights,local.bodyWeights,remote.bodyWeights),
    changes:Object.values(mergeRecords(keyed(prior.changes,c=>c.date),keyed(local.changes,c=>c.date),keyed(remote.changes,c=>c.date))).sort((a,b)=>a.date.localeCompare(b.date)),
    habits:Object.values(mergeRecords(keyed(prior.habits,h=>h.id),keyed(local.habits,h=>h.id),keyed(remote.habits,h=>h.id))).sort((a,b)=>a.since.localeCompare(b.since)||a.id.localeCompare(b.id)),
    checks:mergeRecords(prior.checks,local.checks,remote.checks,mergeRecords),
    sessions:mergeRecords(prior.sessions,local.sessions,remote.sessions,mergeSession),
  };
}

export async function saveAccountJournal(client:SupabaseClient,owner:string,localState:State,base:State|undefined,signal:AbortSignal) {
  const local=parseJournal(localState);
  const {data,error}=await client.from('forge_journals').select('revision,journal').eq('user_id',owner).abortSignal(signal).maybeSingle();
  if (error) throw error;
  const remote=data?parseJournal(data.journal):undefined;
  const journal=remote?mergeJournal(base,local,remote):local;
  if (remote&&sameValue(journal,remote)) return journal;
  const values={journal,revision:(data?.revision??0)+1};
  const request=data?client.from('forge_journals').update(values).eq('user_id',owner).eq('revision',data.revision):
    client.from('forge_journals').insert({...values,user_id:owner});
  const {data:saved,error:writeError}=await request.select('revision').abortSignal(signal).maybeSingle();
  if (writeError&&writeError.code!=='23505') throw writeError;
  return saved?journal:null;
}
