'use client';
import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mergeJournal, sameValue, saveAccountJournal } from './account-journal';
import { initial, localDate, type State } from './model';
import { demoDate, demoJournal } from './demo';
export type Update = (fn: (s: State)=>State)=>Promise<boolean>;
let database: Promise<IDBDatabase> | undefined;
function openDB() {
  return database ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open('forge-training',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('journal');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{database=undefined;reject(req.error)};
  });
}
type LocalJournal = {state:State;base?:State};

// Read the current journal and cloud baseline together so a delayed request cannot lose local edits.
async function journalTransaction<T>(key:string, process:(saved:LocalJournal,store:IDBObjectStore)=>T):Promise<T> {
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('journal','readwrite'), store=tx.objectStore('journal');
    const record=store.get(key), baseline=store.get(key+':server');
    let result:T;
    baseline.onsuccess=()=>{
      try {
        const state=record.result??(key==='demo-v1'?demoJournal(demoDate(localDate())):initial(localDate()));
        if (state.version!==1) throw new Error('Unsupported journal version');
        if (!record.result) store.put(state,key);
        result=process({state,base:baseline.result},store);
      } catch(error) {tx.abort();reject(error);}
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error??new Error('Device storage is unavailable.'));
  });
}

function transact(key:string,change?:(state:State)=>State) {
  return journalTransaction(key,({state},store)=>{
    const next=change?change(state):state;
    if (change) store.put(next,key);
    return next;
  });
}

export const readDeviceJournal=()=>transact('v1');

function cloudMessage(error:unknown) {
  const issue=error as {code?:string};
  return issue?.code==='PGRST205'||issue?.code==='42P01'
    ? 'Saved on this device. The FORGE journal table still needs to be installed in Supabase.'
    : 'Saved on this device. Supabase is unavailable, and FORGE will retry.';
}

export function useJournal(demo:boolean,accountId?:string,client?:SupabaseClient) {
  const key = demo ? 'demo-v1' : accountId ? 'account-v1:'+accountId : 'v1';
  const [state,setState]=useState<State|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [cloudStatus,setCloudStatus]=useState<'loading'|'saving'|'saved'|'offline'|'error'>('loading');
  const [cloudError,setCloudError]=useState('');
  const queueSave=useRef<()=>void>(()=>{});
  const reload=useRef<()=>void>(()=>{});
  const serial=useRef(0), pending=useRef(0), channel=useRef<BroadcastChannel|null>(null);
  useEffect(()=>{
    let alive=true;
    const load=async()=>{
      const seq=serial.current;
      try{
        const latest=await transact(key);
        if(alive && seq===serial.current && !pending.current){setState(latest);setError('');}
      }catch{if(alive)setError('Device storage is unavailable. Allow browser storage and reload FORGE.');}
    };
    reload.current=()=>void load();
    if(typeof BroadcastChannel!=='undefined'){
      channel.current=new BroadcastChannel('forge-journal:'+key);
      channel.current.onmessage=()=>{void load();queueSave.current();};
    }
    void load();
    window.addEventListener('focus',load);
    return ()=>{alive=false;reload.current=()=>{};window.removeEventListener('focus',load);channel.current?.close();channel.current=null;};
  },[key]);
  useEffect(()=>{
    if (!client||!accountId||demo) return;
    let active=true, running=false, queued=false;
    let debounce:number|undefined, retry:number|undefined;
    const connection=new AbortController();

    function schedule() {
      window.clearTimeout(debounce);
      window.clearTimeout(retry);
      debounce=window.setTimeout(()=>void save(),350);
    }

    async function save() {
      if (!active||!client||!accountId) return;
      if (!navigator.onLine){setCloudStatus('offline');return;}
      if (running){queued=true;return;}
      running=true;
      setCloudStatus('saving');
      try {
        const before=await journalTransaction(key,saved=>saved);
        if (!active) return;
        const cloud=await saveAccountJournal(client,accountId,before.state,before.base,connection.signal);
        if (!active) return;
        if (!cloud){queued=true;return;}
        const accepted=await journalTransaction(key,({state,base},store)=>{
          if (!sameValue(base,before.base)) return null;
          const next=sameValue(state,before.state)?cloud:mergeJournal(before.state,state,cloud);
          if (!sameValue(base,cloud)) store.put(cloud,key+':server');
          if (!sameValue(state,next)) store.put(next,key);
          return {changed:!sameValue(state,next),pending:!sameValue(next,cloud)};
        });
        if (!active) return;
        if (!accepted||accepted.pending) queued=true;
        if (accepted?.changed){
          reload.current();
          channel.current?.postMessage('updated');
        }
        setCloudError('');
        setCloudStatus(queued?'saving':'saved');
      } catch(error) {
        if (active){
          setCloudError(navigator.onLine?cloudMessage(error):'');
          setCloudStatus(navigator.onLine?'error':'offline');
          retry=window.setTimeout(()=>void save(),15_000);
        }
      } finally {
        running=false;
        if (active&&queued){queued=false;schedule();}
      }
    }

    const offline=()=>{setCloudError('');setCloudStatus('offline');};
    queueSave.current=schedule;
    window.addEventListener('online',schedule);
    window.addEventListener('offline',offline);
    window.addEventListener('focus',schedule);
    schedule();
    return ()=>{
      active=false;
      connection.abort();
      queueSave.current=()=>{};
      window.clearTimeout(debounce);
      window.clearTimeout(retry);
      window.removeEventListener('online',schedule);
      window.removeEventListener('offline',offline);
      window.removeEventListener('focus',schedule);
    };
  },[client,accountId,demo,key]);

  const update:Update=(fn)=>{
    serial.current++; pending.current++;setSaving(true);setState(s=>s?fn(s):s);
    return transact(key,fn).then(latest=>{
      if(pending.current===1){setState(latest);setError('');}
      channel.current?.postMessage('updated');
      if (client&&accountId){setCloudStatus('saving');queueSave.current();}
      return true;
    }).catch(async()=>{
      setError('Could not save this change. Check available browser storage and try again.');
      try {const saved=await transact(key);if(pending.current===1)setState(saved);}catch{}
      return false;
    }).finally(()=>{pending.current--;if(!pending.current)setSaving(false);});
  };
  return {state,update,error,saving,cloudStatus,cloudError};
}
