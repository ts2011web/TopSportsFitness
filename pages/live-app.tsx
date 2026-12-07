import {useEffect,useState,useRef,useCallback,type FormEvent} from 'react';
import type {Session} from '@supabase/supabase-js';
import {LogIn,ShieldCheck} from 'lucide-react';
import SessionGuard from './session-guard';
import {loginIdentifier} from '../lib/usernames';
import {sessionIdentity} from '../lib/idle-session';
import ClubDashboard from '../app/club-dashboard';
import {supabase,assetPath} from './live-client';

export default function LiveApp(){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true);
 const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[denied,setDenied]=useState('');
 const blockedSession=useRef<string|null>(null);
 const sessionRef=useRef(session);sessionRef.current=session;
 const expire=useCallback(()=>{
  const id=session?sessionIdentity(session.access_token)?.id:null;
  if(id){blockedSession.current=id;try{localStorage.setItem(`ts-cockpit-activity:${id}`,'0')}catch{}}
  setBusy(true);setSession(null);setPassword('');setDenied('');setMessage('Du wurdest nach 60 Minuten Inaktivität abgemeldet. Bitte melde dich erneut an.');
  void (async()=>{try{await supabase.rpc('cockpit_api',{action:'session.end',payload:{}}).abortSignal(AbortSignal.timeout(5000));await supabase.auth.signOut({scope:'local'});}finally{setBusy(false)}})();
 },[session]);
 useEffect(()=>{window.addEventListener('cockpit-session-expired',expire);return()=>window.removeEventListener('cockpit-session-expired',expire)},[expire]);
 useEffect(()=>{
  let active=true;
  supabase.auth.getSession().then(({data,error})=>{if(active){setSession(data.session);setLoading(false);if(error)setError('Anmeldung konnte nicht geladen werden. Bitte erneut anmelden.')}});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{if(!next||sessionIdentity(next.access_token)?.id!==blockedSession.current)setSession(next);setLoading(false);if(event==='SIGNED_OUT')setDenied('');});
  const logout=()=>{const current=sessionRef.current;const id=current?sessionIdentity(current.access_token)?.id:null;if(id){blockedSession.current=id;try{localStorage.setItem(`ts-cockpit-activity:${id}`,'0')}catch{}}setBusy(true);setMessage('Du bist abgemeldet.');setSession(null);setPassword('');void (async()=>{try{await supabase.rpc('cockpit_api',{action:'session.end',payload:{}}).abortSignal(AbortSignal.timeout(5000));await supabase.auth.signOut({scope:'local'});}finally{setBusy(false)}})();};
  const blocked=(e:Event)=>setDenied((e as CustomEvent).detail);
  window.addEventListener('cockpit-signout',logout);window.addEventListener('cockpit-access-denied',blocked);
  return()=>{active=false;subscription.unsubscribe();window.removeEventListener('cockpit-signout',logout);window.removeEventListener('cockpit-access-denied',blocked)};
 },[]);
 async function submit(e:FormEvent){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  try{
    const {data,error}=await supabase.auth.signInWithPassword({email:loginIdentifier(username),password});if(error)throw error;blockedSession.current=null;const identity=data.session?sessionIdentity(data.session.access_token):null;if(identity){try{localStorage.setItem(`ts-cockpit-activity:${identity.id}`,String(Date.now()))}catch{}}setSession(data.session);setDenied('');setPassword('');
  }catch(e){const raw=e instanceof Error?e.message:'';setError(/invalid login/i.test(raw)?'Nutzername oder Passwort stimmen nicht.':/rate|too many/i.test(raw)?'Zu viele Versuche. Bitte warte etwas und versuche es erneut.':'Anmeldung nicht möglich. Prüfe deine Eingaben und die Verbindung.')}finally{setBusy(false)}
 }
 if(loading)return <main className="auth-shell"><p role="status">Anmeldung wird geprüft …</p></main>;
 if(session&&!denied)return <SessionGuard session={session} onExpired={expire}><ClubDashboard key={session.user.id}/></SessionGuard>;
 const form = <main className="auth-shell"><section className="auth-panel" aria-labelledby="login-title"><img src={assetPath('/topsports-logo.svg')} alt="TOP SPORTS Fitnessclubs" width="145" height="78"/><h1 id="login-title">{denied?'Zugang noch nicht freigegeben':'Willkommen im Club-Cockpit'}</h1><p>{denied||'Melde dich mit deinem persönlichen TOP SPORTS Zugang an.'}</p>
 {denied?<button className="button secondary" onClick={()=>window.dispatchEvent(new Event('cockpit-signout'))}>Mit anderem Konto anmelden</button>:<form onSubmit={submit}>
 <label>Nutzername<input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={40}/></label>
 <label>Passwort<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={1} maxLength={128}/></label>
 {error&&<p role="alert" className="form-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <button className="button primary full" disabled={busy}><LogIn size={18}/>{busy?'Bitte warten …':'Anmelden'}</button>
 <p className="section-note">Deinen Nutzernamen und dein Passwort erhältst du von der Verwaltung. Bei vergessenen Zugangsdaten wende dich bitte an den Admin.</p>
 </form>}
 <p className="auth-note"><ShieldCheck size={17}/>Nur freigegebene Mitarbeiter erhalten Zugriff auf Clubdaten.</p></section></main>;
 return session&&!denied?<SessionGuard session={session} onExpired={expire}>{form}</SessionGuard>:form;
}
