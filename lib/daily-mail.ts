import type {AdminMonth} from './admin-month';
import type {Config} from './dashboard';

export function yesterday(today:string){
 const d=new Date(today+'T12:00:00Z');
 d.setUTCDate(d.getUTCDate()-1);
 return d.toISOString().slice(0,10);
}
const order=['echterdingen','reutlingen','leinfelden','kornwestheim','nuertingen','degerloch'];
const rank=(id:string)=>order.includes(id)?order.indexOf(id):order.length;
export function dailyMail(month:AdminMonth,base?:Config){
 const day=yesterday(month.today);
 const last=month.days.find(d=>d.date===day);
 if(!last||month.period!==day.slice(0,7)||month.period<month.firstPeriod||!month.clubs.length)throw Error('Für gestern ist keine CÜ-Übersicht verfügbar.');
 const baseline=month.baseline>=month.period+'-01';
 if(baseline&&month.baseline<=day&&(!base||base.period!==month.period||base.asOf!==month.baseline))throw Error('Der Ausgangsstand hat sich geändert. Bitte neu laden.');
 const lines=[...month.clubs].sort((a,b)=>rank(a.id)-rank(b.id)).map(c=>{
  const cell=last.clubs.find(x=>x.clubId===c.id);
  const dayValue=cell?.report?.total??(day<=month.baseline?'kein Einzelwert':'CÜ offen');
  const initial=baseline?base?.clubs.find(x=>x.id===c.id)?.contracts:0;
  let total=initial??0,missing=0;
  for(const d of month.days){
   if(d.date>day||d.date<=month.baseline)continue;
   const report=d.clubs.find(x=>x.clubId===c.id)?.report;
   if(report)total+=report.total;else missing++;
  }
  const value=month.baseline>day||initial===undefined?'nicht verfügbar':String(total);
  const note=missing?' ('+missing+(missing===1?' CÜ offen':' CÜs offen')+')':'';
  return c.name+': '+dayValue+' gestern · '+value+' im Monat'+note;
 });
 const date=day.split('-').reverse().join('.');
 return {subject:'CÜ '+date,body:['Das gestrige Tagesergebnis aus allen Clubs:','',...lines,'','Monatsstand bis einschließlich '+date+'.'].join('\n')};
}
