export function reorderTools<T extends {id:string}>(tools:T[],fromId:string,toId:string):T[]{
 const from=tools.findIndex(t=>t.id===fromId),to=tools.findIndex(t=>t.id===toId);
 if(from<0||to<0||from===to)return tools;
 const next=[...tools];const [item]=next.splice(from,1);next.splice(to,0,item);return next;
}
