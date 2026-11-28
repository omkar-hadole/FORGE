import { initial, localDate, type State } from './model.ts';
import { demoJournal, demoDate } from './demo.ts';
let database: Promise<IDBDatabase> | undefined;
export function openDB() {
  return database ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open('forge-training',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('journal');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{database=undefined;reject(req.error)};
  });
}
type LocalJournal = {state:State;base?:State};

// Read the current journal and cloud baseline together so a delayed request cannot lose local edits.
export async function journalTransaction<T>(key:string, process:(saved:LocalJournal,store:IDBObjectStore)=>T):Promise<T> {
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

export function transact(key:string,change?:(state:State)=>State) {
  return journalTransaction(key,({state},store)=>{
    const next=change?change(state):state;
    if (change) store.put(next,key);
    return next;
  });
}
