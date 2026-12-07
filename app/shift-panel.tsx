import {useEffect,useRef,useState} from 'react';
import {Plus,Save,Check} from 'lucide-react';
import {apiFetch} from '@/lib/cockpit-client';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import type {Snapshot} from '@/lib/dashboard';
import {todayBerlin} from '@/lib/memberships';
import {tariffKeys,tariffLabels,emptyCounts,countsSchema,reportTotal,type TariffCounts} from '@/lib/club-reports';
export type ShiftEntry={id:string;clubId:string;signedOn:string;employeeName:string;counts:TariffCounts;online:number;total:number;version:number;reportId:string|null;updatedAt:string;own:boolean};
export default function ShiftPanel({snapshot,onClose}:{snapshot:Snapshot;onClose:()=>void}){
 const [club,setClub]=useState(''),[day,setDay]=useState(todayBerlin()),[entry,setEntry]=useState<ShiftEntry|null>(null);
 const [counts,setCounts]=useState<TariffCounts>({...emptyCounts}),[online,setOnline]=useState(0),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[loadFailed,setLoadFailed]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(''),[reload,setReload]=useState(0);
 const id=useRef(crypto.randomUUID()),pending=useRef(false);
 useEffect(()=>{
  const abort=new AbortController();setEntry(null);setCounts({...emptyCounts});setOnline(0);setDirty(false);setError('');setStatus('');setLoadFailed(false);id.current=crypto.randomUUID();
  if(!club||!day)return;setLoading(true);
  void (async()=>{try{const r=await apiFetch(`/api/shifts?clubId=${encodeURIComponent(club)}&signedOn=${encodeURIComponent(day)}`,{signal:abort.signal});const d=await r.json() as {entries:ShiftEntry[];error?:string};if(!r.ok)throw Error(d.error);if(abort.signal.aborted)return;const own=d.entries.find(e=>e.own);if(own){setEntry(own);setCounts({...emptyCounts,...own.counts});setOnline(own.online);id.current=own.id}}catch(e){if(!abort.signal.aborted){setLoadFailed(true);setError(e instanceof Error?e.message:'Protokoll konnte nicht geladen werden.')}}finally{if(!abort.signal.aborted)setLoading(false)}})();return()=>abort.abort();
 },[club,day,reload]);
 const locked=!!entry?.reportId,total=reportTotal(counts);
 async function save(e:React.FormEvent){e.preventDefault();if(pending.current||locked)return;setError('');setStatus('');if(!countsSchema.safeParse(counts).success||!Number.isInteger(online)||online<0||online>total){setError('Bitte ganze Zahlen eingeben. Online darf die Gesamtzahl nicht übersteigen.');return}pending.current=true;setBusy(true);
  try{const r=await apiFetch('/api/shifts',{method:'POST',body:JSON.stringify({id:id.current,clubId:club,signedOn:day,counts,online,version:entry?.version||0})});const d=await r.json() as {error?:string;version:number};if(!r.ok)throw Error(d.error);setEntry({id:id.current,clubId:club,signedOn:day,employeeName:snapshot.userName||'',counts:{...counts},online,total,version:d.version,reportId:null,updatedAt:new Date().toISOString(),own:true});setDirty(false);setStatus('Schichtprotokoll gespeichert. Die Clubleitung kann es jetzt in die CÜ übernehmen.')}catch(e){setError(e instanceof Error?e.message:'Speichern fehlgeschlagen.')}finally{pending.current=false;setBusy(false)}
 }
 function discard(){setCounts({...emptyCounts,...entry?.counts});setOnline(entry?.online||0);setDirty(false);setError('');setStatus('')}
 return <Dialog open onOpenChange={open=>{if(!open&&!busy&&!dirty)onClose()}}><DialogContent className="cu-wizard" onInteractOutside={e=>e.preventDefault()}><DialogHeader><DialogTitle>Schichtprotokoll</DialogTitle><DialogDescription>Deine Abschlüsse während der Schicht · {snapshot.userName}</DialogDescription></DialogHeader>
 <div className="form-two"><label>Standort<select aria-label="Standort des Schichtprotokolls" value={club} disabled={busy||dirty} onChange={e=>setClub(e.target.value)}><option value="">Standort auswählen</option>{snapshot.config.clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Tag der Schicht<input aria-label="Tag der Schicht" type="date" value={day} max={todayBerlin()} disabled={busy||dirty} onChange={e=>setDay(e.target.value)}/></label></div>
 <p className="section-note">Ein Protokoll je Mitarbeiter, Standort und Tag. Es zählt erst nach Übernahme in die CÜ zur Zielerreichung. Online ist bereits in den Tarifzahlen enthalten.</p>
 {loading?<p role="status">Protokoll wird geladen …</p>:club&&day&&<form onSubmit={save} className="cu-entry-form">
 {locked&&<p className="notice" role="status"><Check size={18}/>Bereits in die CÜ übernommen. Korrekturen erfolgen durch Clubleitung oder Admin in der Tagesmeldung.</p>}
 <fieldset disabled={busy||locked||loadFailed}><legend>Mitgliedschaften nach Vertragsart</legend><div className="cu-tariffs">{tariffKeys.map(k=><div key={k}><label>{tariffLabels[k]}<input aria-label={tariffLabels[k]} type="number" min="0" max="9999" step="1" value={counts[k]} onChange={e=>{setCounts({...counts,[k]:Number(e.target.value)});setDirty(true);setStatus('')}}/></label><button type="button" className="text-button" aria-label={`${tariffLabels[k]} hinzufügen`} disabled={counts[k]>=9999} onClick={()=>{setCounts({...counts,[k]:counts[k]+1});setDirty(true);setStatus('')}}><Plus size={15}/>1 Abschluss</button></div>)}</div><label>Davon online<input aria-label="Online-Mitgliedschaften im Schichtprotokoll" type="number" min="0" max={total} value={online} onChange={e=>{setOnline(Number(e.target.value));setDirty(true);setStatus('')}}/></label></fieldset>
 <p className="cu-subtotal">Gesamt: <strong>{total}</strong> · davon {online} online</p>
 {entry&&<p className="section-note">Zuletzt gespeichert: {new Date(entry.updatedAt).toLocaleString('de-DE')}</p>}
 {dirty&&<p role="status">Noch nicht gespeichert. Bitte vor dem Wechsel von Standort oder Tag speichern oder verwerfen.</p>}
 {!locked&&<div className="save-actions"><button className="button primary" disabled={busy||loadFailed||(!dirty&&!!entry)}><Save size={17}/>{busy?'Wird gespeichert …':'Schichtprotokoll speichern'}</button>{dirty&&<button type="button" className="button secondary" disabled={busy} onClick={discard}>Änderungen verwerfen</button>}</div>}
 </form>}
 {status&&<p role="status">{status}</p>}{error&&<div role="alert" className="form-error"><p>{error}</p><button className="text-button" disabled={busy||dirty} onClick={()=>setReload(n=>n+1)}>Neu laden</button></div>}
 <button className="button secondary" disabled={busy||dirty} onClick={onClose}>Zur Übersicht</button>
 </DialogContent></Dialog>;
}
