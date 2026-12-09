import type {Snapshot} from './dashboard';
export type AnalyticsReport={id:string;signedOn:string;total:number;online:number;cancelledAt:string|null};
export type ReportMap=Record<string,AnalyticsReport[]>;
export function lastDay(period:string){return new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).toISOString().slice(0,10)}
export function priorYearPeriod(period:string){return String(Number(period.slice(0,4))-1)+period.slice(4)}
export function comparableCutoff(period:string,currentCutoff:string){return period+'-'+String(Math.min(Number(currentCutoff.slice(8)),Number(lastDay(period).slice(8)))).padStart(2,'0')}
export function analyzeMonth(snapshot:Snapshot,reports:ReportMap,clubIds:string[],today:string,through?:string){
 const {config}=snapshot,period=config.period,cutoff=[lastDay(period),today,through||lastDay(period)].sort()[0];
 const selected=config.clubs.filter(c=>clubIds.includes(c.id));
 const active:ReportMap=Object.fromEntries(selected.map(c=>[c.id,(reports[c.id]||[]).filter(r=>!r.cancelledAt&&r.signedOn.startsWith(period+'-')&&r.signedOn<=cutoff)]));
 const clubs=selected.map(c=>({...c,contracts:c.contracts+active[c.id].filter(r=>r.signedOn>config.asOf).reduce((n,r)=>n+r.total,0)}));
 const days=Array.from({length:Number(lastDay(period).slice(8))},(_,i)=>{
  const date=period+'-'+String(i+1).padStart(2,'0');const recorded=clubs.map(c=>active[c.id].find(r=>r.signedOn===date));
  const count=recorded.filter(Boolean).length,missing=date<=cutoff&&date>config.asOf?clubs.length-count:0;
  return {date,total:count?recorded.reduce((n,r)=>n+(r?.total||0),0):null,count,missing,status:date>cutoff?'future':count===clubs.length&&clubs.length?'complete':date<=config.asOf?'baseline':count?'partial':'missing'};
 });
 return {clubs,days,cutoff,missing:days.reduce((n,d)=>n+d.missing,0),baselineComparable:config.asOf<=cutoff,
  contracts:clubs.reduce((n,c)=>n+c.contracts,0),departures:clubs.reduce((n,c)=>n+c.departures,0),
  remaining:clubs.filter(c=>c.target>0).reduce((n,c)=>n+Math.max(0,c.target-c.contracts),0),noTarget:clubs.filter(c=>c.target===0).length};
}
export type MonthAnalysis=ReturnType<typeof analyzeMonth>;
export function yearComparison(current:MonthAnalysis,previous:MonthAnalysis|null){
 if(!previous)return {available:false as const,reason:'Für diesen Vorjahresmonat sind keine Monatsdaten hinterlegt.'};
 if(current.clubs.length!==previous.clubs.length||current.clubs.some(c=>!previous.clubs.some(p=>p.id===c.id)))return {available:false as const,reason:'Die Standortauswahl ist im Vorjahr nicht vollständig vorhanden.'};
 if(!previous.baselineComparable||!current.baselineComparable)return {available:false as const,reason:'Der Ausgangsstand lässt sich nicht auf den gleichen Kalendertag aufteilen.'};
 if(current.missing||previous.missing)return {available:false as const,reason:'Für einen verlässlichen Vergleich fehlen noch CÜs im gewählten Zeitraum oder im Vorjahr.'};
 const delta=current.contracts-previous.contracts;
 return {available:true as const,current:current.contracts,previous:previous.contracts,delta,percent:previous.contracts?delta/previous.contracts*100:null};
}
