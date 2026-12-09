import {emptyCounts,tariffKeys,type TariffCounts} from './club-reports';
export type SaleEntry={id:string;clubId:string;signedOn:string;employeeName:string;counts:TariffCounts;online:number;total:number;version:number;reportId:string|null;updatedAt:string;own:boolean};
export type EmployeeSales={key:string;clubId:string;name:string;total:number;online:number;counts:TariffCounts;entries:SaleEntry[]};
export function shortEmployeeName(name:string){const parts=name.trim().normalize('NFC').split(/\s+/).filter(Boolean);return parts.length>1?`${parts[0]} ${Array.from(parts[parts.length-1])[0].toLocaleUpperCase('de-DE')}.`:parts[0]||'Unbekannt'}
export function groupSales(entries:SaleEntry[]){
 const groups=new Map<string,EmployeeSales>();
 for(const e of entries){const name=e.employeeName.trim().normalize('NFC').replace(/\s+/g,' '),key=JSON.stringify([e.clubId,name.toLocaleLowerCase('de-DE')]);let g=groups.get(key);if(!g){g={key,clubId:e.clubId,name,total:0,online:0,counts:{...emptyCounts},entries:[]};groups.set(key,g)}g.total+=e.total;g.online+=e.online;g.entries.push(e);for(const k of tariffKeys)g.counts[k]+=e.counts[k]||0}
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'de')||a.clubId.localeCompare(b.clubId));
}
