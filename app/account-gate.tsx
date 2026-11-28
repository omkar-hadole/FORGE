'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { ArrowRight, ArrowUpRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import Journal from './journal';
import {device} from '../lib/reminders/device';

const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let authClient: SupabaseClient | undefined;

export default function AccountGate() {
  const [user,setUser] = useState<User|null|undefined>(undefined);
  const [local,setLocal] = useState(false);
  const configured = !!projectUrl && !!publishableKey;

  useEffect(()=>{
    if (!projectUrl || !publishableKey) return;
    authClient ??= createClient(projectUrl,publishableKey);
    const {data:{subscription}} = authClient.auth.onAuthStateChange((_event,session)=>{
      setUser(session?.user ?? null);
      if (session?.user) setLocal(false);
    });
    return ()=>subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    if(user===null && location.hash.startsWith('#notification=')){
      void device().then(d=>{if(d?.enabled&&d.key==='v1')setLocal(true)});
    }
  },[user]);
  if (!configured) return <Journal/>;
  if (user) return <Journal key={user.id} account={{id:user.id,email:user.email,client:authClient!}} onSignOut={async()=>{
    const {error}=await authClient!.auth.signOut({scope:'local'});
    if (error) throw error;
  }}/>;
  if (local) return <Journal key="local" onSignIn={()=>setLocal(false)}/>;
  return <LoginScreen client={authClient} checking={user===undefined} continueLocally={()=>setLocal(true)}/>;
}

function LoginScreen({client,checking,continueLocally}:{
  client:SupabaseClient|undefined; checking:boolean; continueLocally:()=>void;
}) {
  const [visible,setVisible] = useState(false);
  const [busy,setBusy] = useState(false);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [error,setError] = useState('');

  useEffect(()=>{document.documentElement.dataset.theme='dark'},[]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy || checking) return;
    setBusy(true);
    setError('');
    try {
      const {error} = await client.auth.signInWithPassword({email:email.trim(),password});
      if (error) throw error;
    } catch(error) {
      setError(error instanceof Error?error.message:'Could not reach the sign-in service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-shell">
    <div className="login-scene" aria-hidden="true"/>
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-content">
        <div className="login-heading">
          <div className="brand login-brand"><img src="/mark.svg" alt=""/><span>FORGE</span></div>
          <h1 id="login-title">Sign in</h1>
          <p className="muted">Open your training journal.</p>
        </div>
        <form className="form-stack login-form" onSubmit={submit}>
          <label htmlFor="login-email">Email
            <span className="login-field">
              <Mail size={17} aria-hidden="true"/>
              <input id="login-email" required type="email" name="email" autoComplete="username"
                autoCapitalize="none" spellCheck={false} value={email} onChange={event=>setEmail(event.target.value)} disabled={busy}/>
            </span>
          </label>
          <div className="login-password-field">
            <label htmlFor="login-password">Password</label>
            <div className="login-field">
              <LockKeyhole size={17} aria-hidden="true"/>
              <input id="login-password" required type={visible?'text':'password'} name="password"
                autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)} disabled={busy}/>
              <button className="icon-btn login-password-toggle" type="button" aria-label={visible?'Hide password':'Show password'}
                onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
            </div>
          </div>
          {error&&<p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary login-submit" disabled={checking||busy}>
            <span>{checking?'Checking session…':busy?'Signing in…':'Sign in'}</span><ArrowRight size={18}/>
          </button>
        </form>
        <div className="login-alternatives">
          <button type="button" disabled={busy} onClick={continueLocally}>Continue on this device</button>
          <a href="/demo">Open demo <ArrowUpRight size={14}/></a>
        </div>
      </div>
    </section>
  </main>;
}
