const ts=require('typescript'),fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const out={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/member-documents.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:out});
const {documentErrors,createDocumentModel,validDocumentDate}=out;
const fixture={kind:'pause',clubId:'nuertingen',firstName:'Jürgen',lastName:'Müller',birthDate:'1990-04-03',memberNumber:'123',issuedOn:'2026-12-10',start:'2027-01-01',end:'2027-01-31',confirmationPeriod:'active',recipient:'both',currentTariff:'Basic 12 Monate',newTariff:'All-In 24 Monate',reason:''};
const errors=d=>documentErrors(d,['nuertingen'],'2026-12-10');
assert.equal(errors(fixture).length,0);
assert.ok(errors({...fixture,clubId:'other'}).length);
assert.ok(errors({...fixture,birthDate:'2027-01-01'}).length);
assert.ok(errors({...fixture,end:'2026-12-31'}).length);
assert.equal(validDocumentDate('2026-02-30'),false);
assert.equal(validDocumentDate('2024-02-29'),true);
assert.ok(errors({...fixture,kind:'change',newTariff:fixture.currentTariff}).length);
for(const kind of ['pause','epassi','change']){const m=createDocumentModel({...fixture,kind},'Nürtingen');assert.ok(m.paragraphs.some(p=>p.includes('erst nach Bestätigung')));assert.ok(m.name.includes('Jürgen Müller'));}
const confirmation={...fixture,kind:'confirmation',start:'2025-01-01',end:'2026-11-30',confirmationPeriod:'period'};
assert.equal(errors(confirmation).length,0);
assert.ok(errors({...confirmation,end:'2026-12-31'}).length);
for(const recipient of ['employer','insurance','both']){const m=createDocumentModel({...confirmation,recipient},'Nürtingen');assert.equal(m.isApplication,false);assert.ok(m.paragraphs[0].includes('01.01.2025 bis zum 30.11.2026'));assert.equal(m.paragraphs[1].includes('Arbeitgeber'),recipient!=='insurance');assert.equal(m.paragraphs[1].includes('Krankenkasse'),recipient!=='employer');}
console.log('PASS all document templates, recipient choice, date boundaries and contract-change safeguards.');
