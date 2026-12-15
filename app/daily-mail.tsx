import {useState} from 'react';
import {Mail} from 'lucide-react';
import {apiFetch} from '@/lib/cockpit-client';
import {todayBerlin} from '@/lib/memberships';
import {dailyMail,yesterday} from '@/lib/daily-mail';
import type {AdminMonth} from '@/lib/admin-month';
import type {Snapshot} from '@/lib/dashboard';

export default function DailyMail(){
 const [preview,setPreview]=useState<ReturnType<typeof dailyMail>|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[to,setTo]=useState('');
 async function prepare(){
  setPreview(null);setBusy(true);setError('');
  try{
   const period=yesterday(todayBerlin()).slice(0,7);
   const res=await apiFetch('/api/admin-month?period='+period,{cache:'no-store'});
   if(!res.ok)throw Error('Die CÜ konnte nicht geladen werden. Bitte erneut versuchen.');
   const month=await res.json() as AdminMonth;
   let base;
   if(month.baseline>=period+'-01'&&month.baseline<=yesterday(month.today)){
    const stats=await apiFetch('/api/statistics?period='+period,{cache:'no-store'});
    if(!stats.ok)throw Error('Der Monatsstand konnte nicht geladen werden.');
    base=(await stats.json() as {snapshot:Snapshot|null}).snapshot?.config;
   }
   setPreview(dailyMail(month,base));
  }catch(e){setError(e instanceof Error?e.message:'Bitte erneut versuchen.')}finally{setBusy(false)}
 }
 return <div style={{marginBlock:'16px'}}>
 <button className="button secondary" type="button" disabled={busy} onClick={()=>void prepare()}><Mail size={17}/>{busy?'Lade Tageswerte …':preview?'Vorschau aktualisieren':'CÜ von gestern per E-Mail'}</button>
 {error&&<p role="alert">{error}</p>}
 {preview&&<form className="month-day-detail" action="https://outlook.office.com/mail/deeplink/compose" target="_blank" method="get" rel="noopener noreferrer" onSubmit={e=>{
 e.preventDefault();
 const params=new URLSearchParams({to:to.trim(),subject:preview.subject,body:preview.body});
 window.open('https://outlook.office.com/mail/deeplink/compose?'+params.toString().replaceAll('+','%20'),'_blank','noopener,noreferrer');
 }}>
 <div className="section-heading"><h3>{preview.subject}</h3><button type="button" className="text-button" onClick={()=>{setPreview(null);setTo('')}}>Schließen</button></div>
 <p style={{whiteSpace:'pre-line',lineHeight:1.75,marginBlock:16}}>{preview.body}</p>
 <label style={{display:'grid',gap:6,maxWidth:440}}>Empfänger oder Verteiler<input type="email" placeholder="E-Mail-Adresse" autoComplete="off" maxLength={254} value={to} onChange={e=>setTo(e.target.value)} style={{background:'#191a1c',border:'1px solid #52545a',borderRadius:8,padding:12,minWidth:0}}/></label>
 <p className="section-note">Alle Standorte, unabhängig vom Filter. Empfänger und Absender in Outlook prüfen und dort senden.</p>
 <button className="button primary" type="submit"><Mail size={17}/>In Outlook öffnen</button>
 </form>}</div>
}
