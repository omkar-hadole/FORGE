import {dispatch} from './server';
const runtime=globalThis as typeof globalThis & {forgeDispatcher?:NodeJS.Timeout};
export function startLocalDispatcher(){
  if(runtime.forgeDispatcher)return;
  let busy=false;
  runtime.forgeDispatcher=setInterval(async()=>{
    if(busy)return;
    busy=true;
    try{await dispatch()}catch{console.warn('FORGE reminder dispatcher could not read the local queue.')}
    finally{busy=false}
  },1000);
  runtime.forgeDispatcher.unref();
}
