'use client';
import { useEffect, useRef, useState } from 'react';
import { initial, localDate, type State } from './model';
import { demoDate, demoJournal } from './demo';
export type Update = (fn: (s: State)=>State)=>void;
let database: Promise<IDBDatabase> | undefined;
function openDB() {
  return database ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open('forge-training',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('journal');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{database=undefined;reject(req.error)};
  });
}
// Read and modify in one transaction so simultaneous tabs cannot overwrite unrelated changes.
async function transact(key: 'v1' | 'demo-v1', fn?: (s: State)=>State): Promise<State> {
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('journal','readwrite'), store=tx.objectStore('journal');
    const req=store.get(key); let next: State;
    req.onsuccess=()=>{
      const old=req.result ?? (key === 'demo-v1' ? demoJournal(demoDate(localDate())) : initial(localDate()));
      if(old.version!==1){tx.abort();return;}
      next=fn ? fn(old) : old;
      if(fn || !req.result) store.put(next,key);
    };
    tx.oncomplete=()=>resolve(next);
    tx.onabort=()=>reject(tx.error ?? new Error('Could not save'));
    tx.onerror=()=>reject(tx.error);
  });
}
export function useJournal(demo: boolean) {
  const key = demo ? 'demo-v1' : 'v1';
  const [state,setState]=useState<State|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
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
    if(typeof BroadcastChannel!=='undefined'){channel.current=new BroadcastChannel(demo ? 'forge-demo-updates' : 'forge-updates');channel.current.onmessage=load;}
    void load();
    window.addEventListener('focus',load);
    return ()=>{alive=false;window.removeEventListener('focus',load);channel.current?.close();channel.current=null;};
  },[demo,key]);
  const update:Update=(fn)=>{
    serial.current++; pending.current++;setSaving(true);setState(s=>s?fn(s):s);
    void transact(key,fn).then(latest=>{
      if(pending.current===1){setState(latest);setError('');}
      channel.current?.postMessage('updated');
    }).catch(async()=>{
      setError('Could not save this change. Check available browser storage and try again.');
      try {const saved=await transact(key);if(pending.current===1)setState(saved);}catch{}
    }).finally(()=>{pending.current--;if(!pending.current)setSaving(false);});
  };
  return {state,update,error,saving};
}
