const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),vm=require('vm');
function load(file,imports={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:k=>imports[k]||require(k),URL});return exports}
const documents=load('lib/member-documents.ts'),defs=load('lib/dashboard.ts',{'./member-documents':documents});
let config=structuredClone(defs.launchConfig),revision=1,actor='admin',saves=0;const errors=[];
const snapshot=()=>({config,revision,updatedAt:new Date().toISOString(),role:actor,canEdit:actor==='admin',signedIn:true,userName:'Offline '+actor,entryCounts:{}});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext({viewport:{width:1440,height:1100}});
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),respond=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(url.origin==='http://127.0.0.1:4175'){
   const relative=decodeURIComponent(url.pathname).replace(/^\/TopSportsFitness\//,'');if(relative.includes('..'))return route.abort();const file=path.join('dist-pages',relative||'index.html');
   return fs.existsSync(file)?route.fulfill({contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)}):route.fulfill({status:404,body:''});
  }
  if(url.hostname!=='iwsnablrfbtwrtdvkxsi.supabase.co')return route.abort();
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
  if(url.pathname.endsWith('/token')){
   actor=req.postDataJSON().email.startsWith('admin@')?'admin':'desk';const now=Math.floor(Date.now()/1000),id='00000000-0000-4000-8000-000000000001',b=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
   return respond({access_token:b({alg:'HS256',typ:'JWT'})+'.'+b({sub:id,exp:now+86400,iat:now,session_id:crypto.randomUUID(),role:'authenticated'})+'.fixture',refresh_token:'fixture',expires_in:86400,token_type:'bearer',user:{id,email:actor+'@users.topsports.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}});
  }
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204});
  if(url.pathname.endsWith('/cockpit_api')){
   const {action,payload}=req.postDataJSON();if(action.startsWith('session.'))return respond({active:true});if(action==='dashboard')return respond(snapshot());
   if(action==='sales')return respond({entries:[],employeeNames:[]});if(action==='config.save'){assert.equal(actor,'admin');assert.equal(payload.revision,revision);const parsed=defs.configSchema.safeParse(payload.config);assert.ok(parsed.success);config=structuredClone(parsed.data);revision++;saves++;return respond(snapshot())}
   return respond({entries:[],users:[],pending:[]});
  }
  return respond({message:'unexpected offline request'},400);
 });
 const page=await context.newPage();await page.clock.install();page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:4175/TopSportsFitness/');await page.getByLabel('Nutzername',{exact:true}).fill('admin');await page.getByLabel('Passwort',{exact:true}).fill('OfflineFixture123');await page.getByRole('button',{name:'Anmelden',exact:true}).click();await page.getByRole('button',{name:'Verwalten',exact:true}).click();await page.getByRole('tab',{name:'Dokumentvorlagen',exact:true}).click();
  await page.getByLabel('Überschrift im PDF').fill('Individueller Ruhezeitantrag');await page.getByLabel('Dokumenttext',{exact:true}).fill('Antrag von {{mitglied}} für {{standort}}.\n\nBitte prüfen Sie die Ruhezeit ab {{beginn}}.');
  await page.screenshot({path:'work/document-review/admin-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'work/document-review/admin-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1440,height:1100});
  await page.getByRole('button',{name:'Für alle Clubs speichern',exact:true}).click();await page.getByText('Alles gespeichert',{exact:true}).waitFor();assert.equal(saves,1);assert.equal(config.documentTemplates.pause.title,'Individueller Ruhezeitantrag');
  await page.getByLabel('Dokumenttext',{exact:true}).fill('{{unknown}}');await page.getByRole('button',{name:'Für alle Clubs speichern',exact:true}).click();await page.getByRole('alert').last().waitFor();assert.equal(saves,1);await page.getByRole('button',{name:'Änderungen verwerfen',exact:true}).click();
  await page.getByRole('button',{name:/Dokumente & Anträge/}).click();await page.getByRole('heading',{name:'Individueller Ruhezeitantrag',exact:true}).waitFor();
  // Polling a newer shared config must not change an already-open document.
  config.documentTemplates.pause.title='Neue Fassung nach Öffnung';revision++;const polled=page.waitForResponse(async r=>r.url().endsWith('/cockpit_api')&&(await r.json()).revision===revision);await page.clock.fastForward(21000);await polled;await page.waitForTimeout(100);await page.getByRole('heading',{name:'Individueller Ruhezeitantrag',exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:'Neue Fassung nach Öffnung'}).count(),0);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:/Dokumente & Anträge/}).click();await page.getByRole('heading',{name:'Neue Fassung nach Öffnung',exact:true}).waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Abmelden',exact:true}).click();await page.getByLabel('Nutzername',{exact:true}).fill('desk');await page.getByLabel('Passwort',{exact:true}).fill('OfflineFixture123');await page.getByRole('button',{name:'Anmelden',exact:true}).click();await page.getByRole('heading',{name:/Dein Club/}).waitFor();assert.equal(await page.getByRole('button',{name:'Verwalten',exact:true}).count(),0);await page.getByRole('button',{name:/Dokumente & Anträge/}).click();await page.getByRole('heading',{name:'Neue Fassung nach Öffnung',exact:true}).waitFor();assert.deepEqual(errors,[]);
  console.log('PASS offline admin template save, invalid-placeholder rejection, desktop/mobile, frozen open documents and desk uses templates without edit controls.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
