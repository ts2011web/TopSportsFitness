const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const modules={};
function read(path){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>name==='./club-reports'?modules.counts:require(name)});return exports}
modules.counts=read('lib/club-reports.ts');const {groupSales}=read('lib/sales.ts');
const sale=(club,name,n)=>({id:Math.random().toString(),clubId:club,employeeName:name,total:n,online:1,counts:{...modules.counts.emptyCounts,aktion:n}});
const groups=groupSales([sale('reutlingen','Anna Beispiel',2),sale('reutlingen',' anna  beispiel ',3),sale('nuertingen','Anna Beispiel',1),sale('reutlingen','Tom Muster',4)]);
assert.equal(groups.length,3);const anna=groups.find(g=>g.clubId==='reutlingen'&&g.name==='Anna Beispiel');assert.equal(anna.total,5);assert.equal(anna.counts.aktion,5);assert.equal(anna.online,2);assert.equal(anna.entries.length,2);
console.log('PASS employee grouping, normalized names, separate clubs, tariff totals and online subset.');
