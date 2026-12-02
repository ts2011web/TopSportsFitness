import {useEffect, useState} from 'react';
import type {Session} from '@supabase/supabase-js';
import {supabase} from './live-client';
import {IDLE_WARNING_MS, remainingIdleTime, sessionIdentity} from '../lib/idle-session';

export default function SessionGuard({session, onExpired, children}: {session: Session; onExpired: () => void; children: React.ReactNode}) {
 const [ready, setReady] = useState(false), [remaining, setRemaining] = useState<number|null>(null), [error, setError] = useState('');
 const identity = sessionIdentity(session.access_token), sessionId = identity?.id;
 useEffect(() => {
  if (!identity) { onExpired(); return; }
  const key = `ts-cockpit-activity:${identity.id}`;
  let stopped = false, expired = false, busy = false, dirty = false;
  let last = identity.issued, sent = 0, lastAttempt = 0;
  try { const saved = localStorage.getItem(key); if (saved !== null) last = Number(saved); } catch { /* In-memory fallback; server timeout remains authoritative. */ }
  function readActivity() {
   try { const saved = localStorage.getItem(key); if (saved !== null) last = Number(saved); } catch {}
   return remainingIdleTime(last, Date.now());
  }
  function expire() {
   if (expired || stopped) return;
   expired = true;
   try { localStorage.setItem(key, '0'); } catch {}
   setReady(false); onExpired();
  }
  async function checkServer(touch: boolean) {
   if (busy || expired || stopped) return;
   busy = true; lastAttempt = Date.now();
   const activity = last;
   try {
    const {error: failure} = await supabase.rpc('cockpit_api', {action: touch ? 'session.touch' : 'session.status', payload: {idleMs: Math.max(0, Date.now() - activity)}});
    if (stopped || expired) return;
    if (failure) {
     if (failure.code === 'PT401') expire();
     else if (failure.code === '42501') window.dispatchEvent(new CustomEvent('cockpit-access-denied',{detail:failure.message}));
     else setError('Sitzung konnte nicht geprüft werden. Bitte die Verbindung prüfen und erneut versuchen.');
     return;
    }
    if (!readActivity()) { expire(); return; }
    setReady(true); setError(''); if (touch) { sent = activity; dirty = last > sent; }
   } catch { if (!stopped) setError('Verbindung unterbrochen. Bitte erneut versuchen.'); }
   finally { busy = false; }
  }
  function tick() {
   const left = readActivity();
   if (!left) { expire(); return; }
   setRemaining(left <= IDLE_WARNING_MS ? left : null);
   if (dirty && last > sent && Date.now() - lastAttempt >= 15000) void checkServer(true);
  }
  function activity(event: Event) {
   if (!event.isTrusted || expired) return;
   if (!readActivity()) { expire(); return; }
   if (Date.now() - last < 1000) return;
   last = Date.now(); dirty = true;
   try { localStorage.setItem(key, String(last)); } catch {}
   setRemaining(null);
  }
  const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
  const docs = new Set<Document>();
  function watch(doc: Document) {
   if (docs.has(doc)) return;
   docs.add(doc); events.forEach(name => doc.addEventListener(name, activity, {passive: true, capture: true}));
  }
  // The embedded design editor is same-origin: work there also counts as activity.
  function watchFrames() {
   document.querySelectorAll('iframe').forEach(frame => { try { if (frame.contentDocument) watch(frame.contentDocument); } catch {} });
  }
  const retry = () => { void checkServer(false); };
  watch(document);
  if (!readActivity()) expire(); else void checkServer(false);
  const timer = window.setInterval(tick, 1000), frames = window.setInterval(watchFrames, 2000);
  window.addEventListener('storage', tick); window.addEventListener('focus', tick); document.addEventListener('visibilitychange', tick);
  window.addEventListener('cockpit-session-retry', retry);
  return () => { stopped = true; clearInterval(timer); clearInterval(frames); docs.forEach(doc => events.forEach(name => doc.removeEventListener(name, activity, true))); window.removeEventListener('storage', tick); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick); window.removeEventListener('cockpit-session-retry', retry); };
  // Refreshing a JWT must never restart the inactivity deadline.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [sessionId]);
 if (!ready) return <main className="auth-shell"><section className="auth-panel"><h1>Sitzung wird geprüft</h1>{error ? <><p role="alert">{error}</p><button className="button primary" onClick={() => window.dispatchEvent(new Event('cockpit-session-retry'))}>Erneut versuchen</button><button className="button secondary" onClick={onExpired}>Zur Anmeldung</button></> : <p role="status">Einen Moment bitte …</p>}</section></main>;
 return <>{children}{remaining !== null && <aside className="session-warning" role="status"><span>Automatische Abmeldung in {Math.ceil(remaining / 60000)} Minuten. Nicht gespeicherte Eingaben gehen dabei verloren.</span><button className="button primary" onClick={() => window.dispatchEvent(new Event('focus'))}>Angemeldet bleiben</button></aside>}</>;
}
