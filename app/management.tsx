import {useEffect,useState} from 'react';
import {ArrowUpRight,CalendarDays,ClipboardList,Receipt,UserRoundCheck,Settings2,ChevronRight,Printer} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {apiFetch} from '@/lib/cockpit-client';
import type {Snapshot} from '@/lib/dashboard';
import {todayBerlin} from '@/lib/memberships';
import './management.css';

const tools=[
 {id:'invoice',title:'Trainerrechnungen',icon:Receipt,color:'green',description:'Rechnungen der Trainer aufrufen'},
 {id:'order',title:'Bestelllisten',icon:ClipboardList,color:'blue',description:'Bestellungen für den Club vorbereiten'},
 {id:'campaign',title:'Kampagnenplaner',icon:CalendarDays,color:'orange',description:'Termine, Werbematerial und Folgeaktionen planen'},
 {id:'team',title:'On- & Offboarding',icon:UserRoundCheck,color:'purple',description:'Zugänge, Arbeitskleidung und Schlüssel prüfen'}
] as const;
type Kind=typeof tools[number]['id'];
type Fields=Record<string,string>;
type Entry={id:string;version:number;data:Fields};
const materials=[['flyer','Flyer A5'],['poster','Plakate A1'],['banner','Außenbanner'],['rollup','Roll-ups']];
const tasks=['Cockpit-Zugang','Microsoft Teams','MyWellness','Magicline','Arbeitskleidung','Schlüssel'];
const blank=():Entry=>({id:crypto.randomUUID(),version:0,data:{name:'',date:todayBerlin(),weeks:'6',flyer:'0',poster:'0',banner:'0',rollup:'0',mode:'Onboarding',checks:'000000',notes:''}});
async function request(kind:Kind,clubId:string,entry?:Entry){
 const response=await apiFetch('/api/management',{method:'POST',body:JSON.stringify({kind,clubId,...entry})});
 const value=await response.json();
 if(!response.ok)throw Error(value&&typeof value==='object'&&'error' in value&&typeof value.error==='string'?value.error:'Bitte erneut versuchen.');
 if(entry)return [];
 if(!Array.isArray(value))throw Error('Ungültige Antwort.');
 return value as Entry[];
}
function date(iso:string,offset=0){
 const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);
 return d.toLocaleDateString('de-DE',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'});
}
function Schedule({data,club}:{data:Fields;club:string}){
 const days=Number(data.weeks)*7;
 if(!data.date||!Number.isInteger(days/7)||days<7||days>364)return null;
 const steps:[number,string,string][]=[[-12,'Kreativphase','Erste Entwürfe erstellen'],[-10,'Design prüfen','Druckdaten freigeben'],[-8,'Zentral bestellen','Werbematerial in Auftrag geben'],[-4,'Versand','Material an die Clubs verteilen'],[-3,'Team-Briefing','Angebot und Gesprächsleitfaden besprechen'],[0,'Kampagnenstart','Im Club und online starten'],[days,'Kampagnenende','Aktion abschließen'],[days+2,'Folgeaktion planen','Kreativphase für die nächste Aktion starten'],[days+14,'Nächster Start','Ende der zweiwöchigen Pause']];
 function print(){
  const target=window.open('','_blank');if(!target)return;
  target.opener=null;const doc=target.document;doc.title='Kampagnenplan';
  const style=doc.createElement('style');style.textContent='@page{size:A4;margin:0}body{padding:14mm;font:11pt Arial;color:#191a1c;overflow-wrap:anywhere}h2{border-bottom:4px solid #f9a72b;padding-bottom:12px}li{margin:14px 0}small{display:block}button{display:none}';doc.head.appendChild(style);
  const plan=document.getElementById('management-plan');if(plan)doc.body.appendChild(plan.cloneNode(true));target.print();
 }
 return <section id="management-plan"><h2>TOP SPORTS · {club}</h2><h3>{data.name||'Kampagnenplan'} · {data.weeks} Wochen</h3><p>{materials.map(([k,label])=>label+' × '+data[k]).join(' · ')}</p>
 <ol>{steps.map(([offset,title,detail])=><li key={offset}><time>{date(data.date,offset)}</time> <strong>{title}</strong><small>{detail}</small></li>)}</ol>
 <button type="button" className="button secondary" onClick={print}><Printer size={16}/>Drucken / PDF</button></section>
}
export default function Management({snapshot,club,simple}:{snapshot:Snapshot;club:string;simple:boolean}){
 const clubs=snapshot.config.clubs,admin=snapshot.role==='admin';
 const [active,open]=useState<Kind|null>(null),[links,setLinks]=useState<Record<string,Entry>>({}),[error,fail]=useState(''),[loading,setLoading]=useState(true);
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[reload,retry]=useState(0);
 useEffect(()=>{let stale=false;setLoading(true);fail('');
 Promise.all(['invoice','order'].map(async k=>[k,(await request(k as Kind,''))[0]])).then(values=>{if(!stale)setLinks(Object.fromEntries(values))}).catch(()=>{if(!stale)fail('Links konnten nicht geladen werden.')}).finally(()=>{if(!stale)setLoading(false)});return ()=>{stale=true}},[reload]);
 const current=tools.find(t=>t.id===active);
 function edit(k:Kind){setUrl(links[k]?.data.url||'');open(k)}
 async function saveLink(e:React.FormEvent){e.preventDefault();if(!active||busy)return;
 try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error();}catch{fail('Bitte eine gültige HTTPS-Adresse ohne Zugangsdaten eintragen.');return}
 setBusy(true);try{await request(active,'',{...(links[active]||blank()),data:{url:url.trim()}});open(null);retry(n=>n+1)}catch{fail('Link konnte nicht gespeichert werden. Bitte neu laden.')}finally{setBusy(false)}}
 return <>{error&&!active&&<p role="alert">{error} <button className="text-button" onClick={()=>retry(n=>n+1)}>Neu laden</button></p>}
 <div className={'tools-grid'+(simple?' simple-tiles':'')}>{tools.map(({id,title,icon:Icon,color,description})=>{
 const external=id==='invoice'||id==='order',href=links[id]?.data.url;
 const content=<>{simple?<span className={'tool-icon '+color}><Icon/></span>:<div className="tile-top"><span className={'tool-icon '+color}><Icon size={27}/></span>{external?<ArrowUpRight size={19}/>:<ChevronRight size={19}/>}</div>}<h3>{title}</h3>{!simple&&<p>{description}</p>}{(!simple||external&&!href)&&<span className="tile-bottom">{external?href?'In neuem Tab öffnen':loading?'Wird geladen …':error?'Link nicht verfügbar':admin?'Link hinterlegen':'Noch kein Link hinterlegt':'Öffnen'}</span>}</>;
 return external&&href?<a className="tool-tile" key={id} href={href} target="_blank" rel="noopener noreferrer">{content}</a>:<button className="tool-tile" key={id} disabled={external&&(!admin||loading||!!error)} onClick={()=>edit(id)}>{content}</button>
 })}</div>
 {admin&&<div className="management-links">{tools.slice(0,2).map(t=>links[t.id]&&<button key={t.id} className="text-button" onClick={()=>edit(t.id)}><Settings2 size={15}/>{t.title} · Link ändern</button>)}</div>}
 {current&&<Dialog open onOpenChange={v=>{if(!v&&!busy){open(null);fail('')}}}><DialogContent className="management-dialog"><DialogTitle>{current.title}</DialogTitle><DialogDescription>{current.description}</DialogDescription>
 {current.id==='invoice'||current.id==='order'?<form onSubmit={saveLink}><label>Webadresse für alle Clubleitungen<input type="url" required maxLength={2048} placeholder="https://" value={url} onChange={e=>setUrl(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button disabled={busy} className="button primary">Link speichern</button></form>:<Records kind={current.id} clubs={clubs} initial={club}/>}</DialogContent></Dialog>}</>
}

function Records({kind,clubs,initial}:{kind:'team'|'campaign';clubs:Snapshot['config']['clubs'];initial:string}){
 const [cid,select]=useState(clubs.length===1?clubs[0].id:clubs.some(c=>c.id===initial)?initial:'');
 const [rows,setRows]=useState<Entry[]>([]),[item,set]=useState<Entry|null>(null),[busy,wait]=useState(false),[error,fail]=useState(''),[revision,refresh]=useState(0);
 const team=kind==='team',club=clubs.find(c=>c.id===cid)?.name;
 useEffect(()=>{let stale=false;setRows([]);fail('');if(cid){wait(true);request(kind,cid).then(items=>{if(!stale)setRows(items)}).catch(()=>{if(!stale)fail('Einträge konnten nicht geladen werden.')}).finally(()=>{if(!stale)wait(false)})}return ()=>{stale=true}},[cid,revision,kind]);
 const d=item?.data;
 function change(key:string,value:string){if(item)set({...item,data:{...item.data,[key]:value}})}
 async function save(e:React.FormEvent){e.preventDefault();if(!item||busy||!club)return;wait(true);fail('');
 try{await request(kind,cid,item);set(null);refresh(n=>n+1)}catch(e){fail(e instanceof Error?e.message:'Speichern fehlgeschlagen.')}finally{wait(false)}}
 function field(label:string,key:string,type='text',min=0,max=9999999){return <label key={key}>{label}<input required type={type} value={d?.[key]||''} maxLength={120} {...(type==='number'?{min,max,step:1}:type==='date'?{min:'2000-01-01',max:'2099-12-31'}:{})} onChange={e=>change(key,e.target.value)}/></label>}
 return <><label>Standort<select disabled={busy||!!item} value={cid} onChange={e=>select(e.target.value)}><option value="">Standort auswählen</option>{clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 {club&&(!item||!d?<>{busy?<p>Einträge werden geladen …</p>:error?<><p role="alert">{error}</p><button className="button secondary" onClick={()=>refresh(n=>n+1)}>Erneut laden</button></>:<>
 <button className="button primary" onClick={()=>set(blank())}>{team?'Neue Checkliste':'Neue Kampagne'}</button>
 {!rows.length&&<p>Noch keine {team?'Checklisten':'Kampagnen'} für {club}.</p>}
 {rows.map(r=><button key={r.id} className="management-row" onClick={()=>set(r)}><strong>{r.data.name}</strong><span>{date(r.data.date)} · {team?r.data.mode+' · '+r.data.checks.replaceAll('0','').length+'/6 erledigt':r.data.weeks+' Wochen'}</span><ChevronRight size={17}/></button>)}</>}</>:<form onSubmit={save}>
 {team&&<label>Vorgang<select value={d.mode} onChange={e=>set({...item,data:{...d,mode:e.target.value,checks:'000000'}})} disabled={item.version>0}><option>Onboarding</option><option>Offboarding</option></select></label>}
 {field(team?'Vor- und Nachname':'Kampagnenname','name')}
 <div className="management-pair">{field(team?d.mode==='Onboarding'?'Eintritt':'Austritt':'Kampagnenstart','date','date')}{!team&&field('Dauer in Wochen','weeks','number',1,52)}</div>
 {team?<><strong>{d.checks.replaceAll('0','').length} von 6 erledigt</strong>
 {tasks.map((task,i)=><label className="management-check" key={task}><input type="checkbox" checked={d.checks[i]==='1'} onChange={e=>change('checks',d.checks.slice(0,i)+(e.target.checked?'1':'0')+d.checks.slice(i+1))}/>{task} {i<4?(d.mode==='Onboarding'?'eingerichtet':'deaktiviert'):(d.mode==='Onboarding'?'ausgegeben':'zurückgenommen')}</label>)}
 <label>Notizen (optional, keine Passwörter)<textarea maxLength={600} rows={3} value={d.notes} onChange={e=>change('notes',e.target.value)}/></label></>:<>
 <strong>Werbematerial · Stückzahlen</strong><div className="management-pair">{materials.map(([k,label])=>field(label,k,'number'))}</div><Schedule club={club} data={d}/></>}
 {error&&<p role="alert">{error}</p>}<div className="save-actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>{set(null);fail('');refresh(n=>n+1)}}>Abbrechen</button><button className="button primary" disabled={busy}>{busy?'Speichert …':'Speichern'}</button></div></form>)}</>
}

