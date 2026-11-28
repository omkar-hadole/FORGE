export async function register() {
  if(process.env.NEXT_RUNTIME==='nodejs' && !process.env.VERCEL && process.env.FORGE_PUSH_STORE!=='supabase' && process.env.NEXT_PHASE!=='phase-production-build'){
    const {startLocalDispatcher}=await import('./lib/reminders/local-dispatch');
    startLocalDispatcher();
  }
}
