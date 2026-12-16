import {useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,ClipboardCheck,Plus,RefreshCw,Square,Trash2} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {apiFetch} from '@/lib/cockpit-client';
import {todayBerlin} from '@/lib/memberships';
import type {Config} from '@/lib/dashboard';
import './cleaning.css';

type Props={clubs:Config['clubs'];initial:string};
type Task={id:string;title:string;weekday:number|null;date:string;done:boolean;initials?:string;time?:string};
type Result={day:string;items:Task[]};
const weekdays=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
const format=(day:string)=>day.split('-').reverse().join('.');
function shift(day:string,n:number){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function initialClub({clubs,initial}:Props){return clubs.length===1?clubs[0].id:clubs.some(c=>c.id===initial)?initial:''}
function Club({clubs,id,select}:{clubs:Props['clubs'];id:string;select:(s:string)=>void}){
 return clubs.length===1?<strong>{clubs[0].name}</strong>:<select aria-label="Standort für Reinigung" value={id} onChange={e=>select(e.target.value)}><option value="">Standort auswählen</option>{clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
}
function useList(clubId:string,op:string,date=''){
 const [data,set]=useState<Result>(),[error,fail]=useState(''),[busy,wait]=useState(false);
 const serial=useRef(0),writing=useRef(false);
 async function load(change?:Record<string,unknown>){
  if(writing.current)return false;
  const token=++serial.current;
  if(change){writing.current=true;wait(true)}
  try{
   const r=await apiFetch('/api/cleaning',{method:'POST',body:JSON.stringify({clubId,op,date,...change})});
   const result=await r.json() as Result&{error?:string};
   if(!r.ok||!Array.isArray(result.items))throw Error(result.error||'Reinigung konnte nicht geladen werden.');
   if(token!==serial.current)return false;
   set(result);fail('');return true;
  }catch(e){if(token===serial.current)fail(e instanceof Error?e.message:'Verbindung prüfen.');return false}
  finally{if(change){writing.current=false;wait(false)}}
 }
 useEffect(()=>{
  void load();const poll=()=>{if(!document.hidden)void load()};
  const timer=setInterval(poll,20000);window.addEventListener('focus',poll);
  return ()=>{serial.current++;clearInterval(timer);window.removeEventListener('focus',poll)};
 },[clubId,op,date]);
 return {data,error,busy,load};
}
export function CleaningToday(props:Props){
 const [id,select]=useState(()=>initialClub(props));
 const club=props.clubs.find(c=>c.id===id);
 return <section className="clean clean-today" aria-label="Reinigung heute">
 <h2><ClipboardCheck size={20}/>Reinigung heute</h2>
 <Club clubs={props.clubs} id={club?.id||''} select={select}/>
 {club?<Today key={id} id={id}/>:<p>Wähle deinen Club für die heutige Liste.</p>}</section>
}
function Today({id}:{id:string}){
 const {data,error,busy,load}=useList(id,'today');
 const [chosen,choose]=useState(''),[initials,type]=useState('');
 const pending=data?.items.filter(t=>!t.done)||[];
 const current=pending.find(t=>t.id===chosen);
 function cancel(){choose('');type('')}
 useEffect(()=>{if(!current)cancel()},[current?.id,data?.day]);
 return <><div className="clean-line"><small aria-live="polite">{data?format(data.day)+' · '+pending.length+' offen':'Liste wird geladen …'}</small><button className="text-button" disabled={busy} onClick={()=>void load()} aria-label="Reinigung aktualisieren"><RefreshCw size={16}/></button></div>
 {error&&<p role="alert">{error}</p>}
 {data&&!pending.length&&!error&&<p>{data.items.length?'Alle Aufgaben erledigt.':'Heute ist keine Reinigung eingetragen.'}</p>}
 {pending.map(t=><div className="clean-item" key={t.id}>
 <button className="clean-task" aria-expanded={chosen===t.id} disabled={busy} onClick={()=>{cancel();if(chosen!==t.id)choose(t.id)}}><Square size={19}/><span>{t.title}{!t.weekday&&<small>Einmalig</small>}</span></button>
 {current===t&&data&&<form onSubmit={async e=>{e.preventDefault();if(await load({op:'complete',date:data.day,id:t.id,initials:initials.trim().toUpperCase()}))cancel()}}>
 <label>Dein Kürzel<input autoFocus autoComplete="off" maxLength={6} required pattern="[A-Za-zÄÖÜäöü]{1,6}" title="1 bis 6 Buchstaben" value={initials} onChange={e=>type(e.target.value)} disabled={busy}/></label>
 <div className="clean-line"><button className="button primary" disabled={busy||!initials.trim()}><Check size={16}/>Erledigt</button><button type="button" className="text-button" disabled={busy} onClick={cancel}>Abbrechen</button></div></form>}
 </div>)}</>
}
export function CleaningManager({close,...props}:Props&{close:()=>void}){
 const [id,select]=useState(()=>initialClub(props)),[mode,change]=useState('history');
 const club=props.clubs.find(c=>c.id===id);
 return <Dialog open onOpenChange={v=>{if(!v)close()}}><DialogContent className="management-dialog clean">
 <DialogTitle>Reinigungsplan</DialogTitle><DialogDescription>Tagesprotokoll und Aufgaben für deinen Standort.</DialogDescription>
 <Club clubs={props.clubs} id={club?.id||''} select={select}/>
 {club&&<><div className="view-toggle clean-tabs">{['Tagesprotokoll','Wochenvorlage','Einmalig'].map((label,i)=>{const tab=['history','weekly','once'][i];return <button key={tab} aria-pressed={mode===tab} onClick={()=>change(tab)}>{label}</button>})}</div>
 {mode==='history'?<History key={id} id={id}/>:<Plan key={id+mode} id={id} weekly={mode==='weekly'}/>}</>}</DialogContent></Dialog>
}
function History({id}:{id:string}){
 const [day,change]=useState(todayBerlin);
 return <><div className="clean-line"><button className="button secondary" aria-label="Vortag" disabled={!day||day<='2000-01-01'} onClick={()=>change(shift(day,-1))}><ChevronLeft size={17}/></button>
 <input type="date" aria-label="Tag der Reinigung" value={day} min="2000-01-01" max={todayBerlin()} onChange={e=>change(e.target.value)}/>
 <button className="button secondary" aria-label="Folgetag" disabled={!day||day>=todayBerlin()} onClick={()=>change(shift(day,1))}><ChevronRight size={17}/></button></div>
 {day&&day<=todayBerlin()&&<Log key={day} id={id} day={day}/>}</>
}
function Log({id,day}:{id:string;day:string}){
 const {data,error,load}=useList(id,'history',day);
 if(error)return <button className="text-button" onClick={()=>void load()}>{error} Erneut laden</button>;
 if(!data)return <p>Protokoll wird geladen …</p>;
 return <><strong>{weekdays[(new Date(day+'T12:00Z').getUTCDay()+6)%7]} · {data.items.filter(t=>t.done).length} von {data.items.length} erledigt</strong>
 {!data.items.length&&<p>Für diesen Tag sind keine Aufgaben geplant.</p>}
 {data.items.map(t=><div className="clean-line clean-item" key={t.id}><span>{t.title}{!t.weekday&&<small>Einmalig</small>}</span><strong className={t.done?'clean-done':'clean-open'}>{t.done?t.initials+' · '+t.time+' Uhr':'Offen'}</strong></div>)}</>
}
function Plan({id,weekly}:{id:string;weekly:boolean}){
 const {data,error,load,busy}=useList(id,'week');
 const [title,type]=useState(''),[days,select]=useState<number[]>([]),[date,setDate]=useState(todayBerlin),[remove,confirm]=useState(''),[notice,say]=useState('');
 const rows=(data?.items||[]).filter(t=>weekly?!!t.weekday:!t.weekday);
 return <><form onSubmit={async e=>{e.preventDefault();say('');if(await load({op:'add',title:title.trim(),mode:weekly?'weekly':'once',days,date})){say('Aufgabe gespeichert.');type('')}}}>
 <label>Aufgabe<input required maxLength={150} disabled={busy} value={title} onChange={e=>{type(e.target.value);say('')}} placeholder="z. B. Cardiobereich nass wischen"/></label>
 {weekly?<fieldset><legend>Jede Woche an diesen Tagen</legend><div className="clean-days">{weekdays.map((name,i)=><button key={name} type="button" disabled={busy} className="button secondary" aria-label={name} aria-pressed={days.includes(i+1)} onClick={()=>select(days.includes(i+1)?days.filter(n=>n!==i+1):[...days,i+1])}>{name.slice(0,2)}</button>)}</div><button type="button" className="text-button" onClick={()=>select(days.length===7?[]:[1,2,3,4,5,6,7])}>{days.length===7?'Auswahl aufheben':'Alle Tage'}</button></fieldset>:<label>Einmalig am<input type="date" required min={data?.day||todayBerlin()} value={date} onChange={e=>setDate(e.target.value)}/></label>}
 <button className="button primary" disabled={!data||busy||!title.trim()||(weekly&&!days.length)}><Plus size={16}/>Aufgabe hinzufügen</button></form>
 {error&&<p role="alert">{error} <button className="text-button" onClick={()=>void load()}>Aktualisieren</button></p>}
 <span role="status">{notice}</span>
 {(weekly?weekdays:['Einmalige Aufgaben']).map((name,i)=>{
 const list=rows.filter(t=>!weekly||t.weekday===i+1);
 return <section key={name}><strong>{name}</strong>{!list.length&&data&&<p>Keine Aufgaben</p>}
 {list.map(t=><div key={t.id} className="clean-item"><div className="clean-line"><span>{!weekly&&format(t.date)+' · '}{t.title}</span><button aria-label={t.title+' entfernen'} className="text-button" disabled={busy} onClick={()=>confirm(t.id)}><Trash2 size={17}/></button></div>
 {remove===t.id&&<><p>{weekly?'Ab heute für diesen Wochentag entfernen?':'Einmalige Aufgabe entfernen?'} Erledigte Einträge bleiben erhalten.</p><div className="clean-line"><button className="button secondary" disabled={busy} onClick={async()=>{if(await load({op:'stop',id:t.id})){confirm('');say('Aufgabe entfernt.')}}}>Entfernen</button><button className="text-button" onClick={()=>confirm('')}>Abbrechen</button></div></>}</div>)}</section>})}</>
}
