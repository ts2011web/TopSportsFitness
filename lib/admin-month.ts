import type {TariffCounts} from './club-reports';
export type DayStatus='entered'|'missing'|'cancelled'|'today'|'future'|'baseline'|'not_started';
export type MonthCell={clubId:string;status:DayStatus;report:null|{id:string;total:number;online:number;counts:TariffCounts;name:string;createdAt:string;updatedAt:string;version:number};salesTotal:number;bookingCount:number;pendingTotal:number;cancelledCount:number};
export type AdminMonth={period:string;today:string;firstPeriod:string;baseline:string;clubs:{id:string;name:string}[];days:{date:string;clubs:MonthCell[]}[]};
export const statusLabels:Record<DayStatus,string>={entered:'Eingetragen',missing:'Offen',cancelled:'Storniert · offen',today:'Heute · ausstehend',future:'Noch nicht fällig',baseline:'Ausgangsstand',not_started:'Vor Erfassungsbeginn'};
export const isMissing=(cell:MonthCell)=>cell.status==='missing'||cell.status==='cancelled';
export function monthSummary(data:AdminMonth,club:string){
 const cells=data.days.flatMap(d=>d.clubs).filter(c=>!club||c.clubId===club);
 return {total:cells.reduce((n,c)=>n+(c.report?.total||0),0),entered:cells.filter(c=>c.report!==null).length,missing:cells.filter(isMissing).length};
}
