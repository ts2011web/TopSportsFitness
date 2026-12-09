import {useEffect,useRef,useState} from 'react';
import {Minus,Plus,Save} from 'lucide-react';
import {apiFetch} from '@/lib/cockpit-client';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import type {Snapshot} from '@/lib/dashboard';
import {todayBerlin} from '@/lib/memberships';
import {tariffKeys,tariffLabels,emptyCounts,countsSchema,reportTotal,type TariffCounts} from '@/lib/club-reports';

export default function SalesPanel({snapshot,initialClub,onClose,onSaved}:{snapshot:Snapshot;initialClub:string;onClose:()=>void;onSaved:()=>void}){
 const [club,setClub]=useState(snapshot.config.clubs.some(c=>c.id===initialClub)?initialClub:snapshot.config.clubs.length===1?snapshot.config.clubs[0].id:'');
 const [day,setDay]=useState(todayBerlin()),[employee,setEmployee]=useState(''),[names,setNames]=useState<string[]>([]);
 const [counts,setCounts]=useState<TariffCounts>({...emptyCounts}),[online,setOnline]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[discard,setDiscard]=useState(false);
 const id=useRef(crypto.randomUUID()),pending=useRef(false),total=reportTotal(counts);
 useEffect(()=>{const abort=new AbortController();setNames([]);if(club)void(async()=>{try{const r=await apiFetch(`/api/sales?clubId=${encodeURIComponent(club)}&signedOn=${day}`,{signal:abort.signal});const d=await r.json() as {names?:string[]};if(r.ok&&!abort.signal.aborted)setNames(d.names||[])}catch{/* Suggestions are optional; saving still validates the club. */}})();return()=>abort.abort()},[club,day]);
 function close(){if(busy)return;if(total||employee.trim())setDiscard(true);else onClose()}
 async function save(e:React.FormEvent){e.preventDefault();if(pending.current)return;setError('');const name=employee.trim().normalize('NFC').replace(/\s+/g,' ');
  if(!club||!day||!/^\S+ .+/.test(name)||!countsSchema.safeParse(counts).success||total<1||!Number.isInteger(online)||online<0||online>total){setError('Bitte Standort, Datum, Vor- und Nachnamen sowie mindestens eine Mitgliedschaft angeben. Online ist ein Teil der Gesamtzahl.');return}
  pending.current=true;setBusy(true);
  try{const r=await apiFetch('/api/sales',{method:'POST',body:JSON.stringify({id:id.current,clubId:club,signedOn:day,employeeName:name,counts,online})});const d=await r.json() as {error?:string};if(!r.ok)throw Error(d.error);onSaved();onClose()}catch(e){setError(e instanceof Error?e.message:'Verbindung unterbrochen. Bitte denselben Verkauf erneut speichern.')}finally{pending.current=false;setBusy(false)}
 }
 return <Dialog open onOpenChange={open=>{if(!open)close()}}><DialogContent className="cu-wizard sales-dialog" onInteractOutside={e=>e.preventDefault()}><DialogHeader><DialogTitle>Verkauf erfassen</DialogTitle><DialogDescription>Wer hat welche Mitgliedschaften verkauft?</DialogDescription></DialogHeader>
 <form onSubmit={save} className="sales-form"><fieldset disabled={busy}><div className="form-two"><label>Standort<select aria-label="Standort des Verkaufs" value={club} onChange={e=>setClub(e.target.value)} required><option value="">Standort auswählen</option>{snapshot.config.clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Verkaufsdatum<input aria-label="Verkaufsdatum" type="date" value={day} max={todayBerlin()} onChange={e=>setDay(e.target.value)} required/></label></div>
 <label>Mitarbeiter<input aria-label="Mitarbeiter" list="sales-employee-names" value={employee} onChange={e=>setEmployee(e.target.value)} placeholder="Vor- und Nachname" maxLength={160} autoComplete="off" required/><datalist id="sales-employee-names">{names.map(n=><option key={n} value={n}/>)}</datalist><small>Bekannte Namen dieses Standorts werden vorgeschlagen.</small></label>
 <div className="sales-tariff-heading"><h3>Mitgliedschaften</h3><span>Anzahl je Vertragsart</span></div><div className="sales-tariffs">{tariffKeys.map(k=><div className="sales-tariff" key={k}><label htmlFor={`sale-${k}`}>{tariffLabels[k]}</label><div className="sales-stepper"><button type="button" aria-label={`${tariffLabels[k]} reduzieren`} disabled={counts[k]<=0} onClick={()=>setCounts(v=>({...v,[k]:v[k]-1}))}><Minus size={16}/></button><input id={`sale-${k}`} aria-label={tariffLabels[k]} type="number" min="0" max="9999" step="1" inputMode="numeric" value={counts[k]} onChange={e=>setCounts({...counts,[k]:Number(e.target.value)})}/><button type="button" aria-label={`${tariffLabels[k]} hinzufügen`} disabled={counts[k]>=9999} onClick={()=>setCounts(v=>({...v,[k]:v[k]+1}))}><Plus size={16}/></button></div></div>)}</div>
 <label className="sales-online">Davon online<input aria-label="Online-Mitgliedschaften beim Verkauf" type="number" min="0" max={total} step="1" value={online} onChange={e=>setOnline(Number(e.target.value))}/></label></fieldset>
 <div className="sales-confirm"><strong>{total} {total===1?'Mitgliedschaft':'Mitgliedschaften'}</strong><span>{snapshot.config.clubs.find(c=>c.id===club)?.name||'Standort noch auswählen'} · {day?new Date(day+'T12:00:00').toLocaleDateString('de-DE'):'Datum auswählen'}</span><small>Online ist enthalten. Die Monatszahlen ändern sich erst durch die CÜ-Übernahme.</small></div>
 {error&&<p role="alert" className="form-error">{error}</p>}
 <div className="save-actions"><button className="button primary" type="submit" disabled={busy||!club||total<1}><Save size={17}/>{busy?'Wird gespeichert …':`${total} ${total===1?'Mitgliedschaft':'Mitgliedschaften'} speichern`}</button><button type="button" className="button secondary" disabled={busy} onClick={close}>Abbrechen</button></div>
 {discard&&<div className="sales-discard" role="alert"><p>Die Eingaben sind noch nicht gespeichert.</p><div className="save-actions"><button type="button" className="button secondary" onClick={()=>setDiscard(false)}>Weiter erfassen</button><button type="button" className="text-button" onClick={onClose}>Eingaben verwerfen</button></div></div>}
 </form></DialogContent></Dialog>;
}
