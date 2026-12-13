const ts=require('typescript'),fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
function load(path,imports={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:k=>imports[k]||require(k),Date,Intl});return exports}
const {analyzeMonth,yearComparison,comparableCutoff}=load('lib/contract-analytics.ts');
const snapshot={config:{period:'2026-12',asOf:'2026-12-02',clubs:[{id:'a',name:'A',contracts:10,target:20,departures:15},{id:'b',name:'B',contracts:0,target:0,departures:0}]}};
const r=(day,total,cancelledAt=null)=>({id:day+total,signedOn:day,total,online:0,cancelledAt});
const reports={a:[r('2026-12-01',10),r('2026-12-03',0),r('2026-12-04',3),r('2026-12-04',99,'cancelled'),r('2026-12-09',50)],b:[]};
const a=analyzeMonth(snapshot,reports,['a'],'2026-12-05');
assert.equal(a.contracts,13);assert.equal(a.remaining,7);assert.equal(a.departures,15);assert.equal(a.missing,1);assert.equal(a.days[2].total,0);assert.equal(a.days[2].status,'complete');assert.equal(a.days[4].total,null);assert.equal(a.days[4].status,'missing');assert.equal(a.days[8].status,'future');
assert.equal(analyzeMonth(snapshot,reports,['b'],'2026-12-05').contracts,0);assert.equal(analyzeMonth(snapshot,reports,['b'],'2026-12-05').noTarget,1);
assert.equal(yearComparison(a,null).available,false);assert.equal(yearComparison(a,a).available,false);
const complete=analyzeMonth(snapshot,{a:[...reports.a,r('2026-12-05',2)]},['a'],'2026-12-05');
assert.equal(complete.contracts,15);const before={...complete,contracts:10};const compare=yearComparison(complete,before);assert.equal(compare.available,true);assert.equal(compare.delta,5);assert.equal(compare.percent,50);assert.equal(yearComparison(complete,{...before,contracts:0}).percent,null);assert.equal(yearComparison(complete,{...before,baselineComparable:false}).available,false);assert.equal(comparableCutoff('2023-02','2024-02-29'),'2023-02-28');
const {reorderTools}=load('lib/tool-order.ts');const tools=[{id:'a'},{id:'b'},{id:'c'}];assert.equal(reorderTools(tools,'a','c').map(t=>t.id).join(','),'b,c,a');assert.equal(tools.map(t=>t.id).join(','),'a,b,c');assert.equal(reorderTools(tools,'missing','c'),tools);assert.equal(reorderTools(tools,'c','a').map(t=>t.id).join(','),'c,a,b');
const counts=load('lib/club-reports.ts');const {shortEmployeeName}=load('lib/sales.ts',{'./club-reports':counts});
assert.equal(shortEmployeeName('  Richard  Rewitzer '),'Richard R.');assert.equal(shortEmployeeName('Özlem Ünal'),'Özlem Ü.');assert.equal(shortEmployeeName('Anna Maria Muster'),'Anna M.');assert.equal(shortEmployeeName('Tom'),'Tom');
const {toolSchema}=load('lib/dashboard.ts',{'./member-documents':load('lib/member-documents.ts')});for(const color of ['orange','blue','green','purple','slate','red','pink','teal','cyan','yellow','lime','white'])assert(toolSchema.safeParse({id:'x',name:'X',description:'',url:'',icon:'fitness',color,kind:'link'}).success);assert(!toolSchema.safeParse({id:'x',name:'X',description:'',url:'',icon:'fitness',color:'untrusted',kind:'link'}).success);
console.log('PASS analytics: baseline, zero/missing/cancelled/future CÜ, club scope, targets, comparable year/zero denominator; reorder stability; abbreviated names; 12 allowed colors');
