import { useEffect, useRef, useState, type ReactNode } from 'react';
type Session = {configured:boolean;authenticated:boolean;clientId?:string;nonce?:string;email?:string};
type GoogleIdentity = {initialize:(options:{client_id:string;nonce:string;callback:(response:{credential:string})=>void;ux_mode:'popup'})=>void;renderButton:(element:HTMLElement,options:{theme:string;size:string;text:string})=>void;disableAutoSelect:()=>void};
const googleIdentity = () => (window as Window & {google?:{accounts:{id:GoogleIdentity}}}).google?.accounts.id;
export default function OwnerGate({children}:{children:ReactNode}) {
  const [session,setSession] = useState<Session|null>(null);
  const [error,setError] = useState('');
  const [attempt,setAttempt] = useState(0);
  const button = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const controller = new AbortController();
    fetch('/api/session',{cache:'no-store',signal:controller.signal}).then(async r=>{
      if (!r.ok) throw Error('Unable to check owner access.');
      const data = await r.json();
      if (typeof data.authenticated!=='boolean') throw Error('Owner verification is unavailable.');
      setSession(data);
    }).catch(e=>{if (!controller.signal.aborted) setError(e.message || 'Unable to check owner access.');});
    return ()=>controller.abort();
  },[attempt]);
  useEffect(()=>{
    if (!session?.configured || session.authenticated || !session.clientId || !session.nonce) return;
    let cancelled=false;
    const setup=()=>{
      const id=googleIdentity();
      if (cancelled || !button.current || !id) return;
      id.initialize({client_id:session.clientId!,nonce:session.nonce!,ux_mode:'popup',callback:async ({credential})=>{
        try {
          const res=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential})});
          const data=await res.json();
          if(!res.ok || data.authenticated!==true) throw Error(data.error || 'Sign-in failed.');
          if (!cancelled) {setError('');setSession({configured:true,authenticated:true,email:data.email});}
        } catch(e) {if (!cancelled) setError(e instanceof Error ? e.message : 'Sign-in failed.');}
      }});
      button.current.replaceChildren();
      id.renderButton(button.current,{theme:'outline',size:'large',text:'signin_with'});
    };
    if(googleIdentity()) {setup();return ()=>{cancelled=true;};}
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;
    script.onload=setup;script.onerror=()=>{if(!cancelled)setError('Google sign-in could not load. Try again.');};
    document.head.appendChild(script);
    return ()=>{cancelled=true;script.remove();};
  },[session]);
  useEffect(()=>{
    if (!session?.authenticated) return;
    const timer=window.setInterval(async()=>{
      try {
        const r=await fetch('/api/session',{cache:'no-store'});
        if(!r.ok) throw Error();
        const data=await r.json();
        if(data.authenticated!==true) setSession(data);
      } catch {setSession(null);setError('Owner verification lost. Sign in again.');}
    },60000);
    return ()=>window.clearInterval(timer);
  },[session?.authenticated]);
  const logout=async()=>{
    try{
      const res=await fetch('/api/session',{method:'DELETE'});
      if(!res.ok) throw Error();
      googleIdentity()?.disableAutoSelect();setSession(null);setError('');setAttempt(n=>n+1);
    } catch {setError('Could not sign out. Try again.');}
  };
  if(session?.authenticated) return <><header className="flex flex-wrap items-center justify-between gap-2 p-3 bg-zinc-900 text-white"><span className="text-sm">Owner studio · $0 external API spend</span><button className="text-sm underline" onClick={logout}>Sign out</button>{error && <p role="alert">{error}</p>}</header>{children}</>;
  return <main className="min-h-screen flex items-center justify-center bg-black text-white p-6"><section className="max-w-md w-full p-6 rounded-2xl border border-zinc-700 bg-zinc-900"><h1 className="text-3xl font-bold">BrandNMotion</h1><p className="mt-3">Private owner studio · Zero-spend testing</p><p className="mt-2 text-zinc-400">Sign in with the authorized Google account to open the studio.</p>{session?.configured===false && <p role="status" className="mt-4">Google owner sign-in is awaiting configuration. The studio is locked until setup is complete.</p>}<div ref={button} className="mt-4"/>{!session && !error && <p role="status">Checking access…</p>}{error && <p role="alert" className="mt-3 text-red-300">{error}</p>}<button className="mt-4 underline" onClick={()=>{setSession(null);setError('');setAttempt(n=>n+1);}}>Retry access check</button></section></main>;
}
