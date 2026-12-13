const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 fs.mkdirSync('work/document-review',{recursive:true});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1100},acceptDownloads:true});
 await context.addInitScript(()=>{window.print=()=>{window.top.__printed=(window.top.__printed||0)+1;window.top.__printText=document.body.innerText;window.top.__printHtml=document.documentElement.outerHTML}});
 const page=await context.newPage(),errors=[],writes=[],outlook=[];let printHtml='';
 async function capture(name,top=true){await page.evaluate(top=>{window.scrollTo(0,0);if(top)document.querySelector('[role=dialog]').scrollTop=0},top);await page.waitForTimeout(300);const b=await page.getByRole('dialog').boundingBox();const v=page.viewportSize();assert.ok(b.x>=-1&&b.x+b.width<=v.width+1&&b.y>=-1&&b.y+b.height<=v.height+1,JSON.stringify({b,v}));await page.screenshot({path:'work/document-review/'+name+'.png',fullPage:false})}
page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>{const r=route.request();if(r.url().startsWith('https://outlook.office.com/')){outlook.push(r.url());return route.fulfill({contentType:'text/html',body:'Offline Outlook fixture – no message sent'})}if(r.url().endsWith('/print-review'))return route.fulfill({contentType:'text/html; charset=utf-8',body:printHtml});if(!r.url().startsWith('http://127.0.0.1:4177/')&&!r.url().startsWith('data:'))return route.abort();if(r.method()!=='GET'){writes.push(r.url());return route.abort()}const pathname=decodeURIComponent(new URL(r.url()).pathname);if(pathname.includes('..'))return route.abort();const file='pages/dist-local-preview'+(pathname==='/'?'/index.html':pathname);const ext=require('node:path').extname(file);const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2'}[ext]||'application/octet-stream';if(!fs.existsSync(file))return route.fulfill({status:404,body:''});return route.fulfill({status:200,contentType:type,body:fs.readFileSync(file)})});
 await page.goto('http://127.0.0.1:4177/');await page.getByRole('button',{name:/Dokumente & Anträge/}).click();
 await page.getByLabel('Ausstellender Standort').selectOption('nuertingen');await page.getByLabel('Vorname',{exact:true}).fill('Jürgen');await page.getByLabel('Nachname',{exact:true}).fill('Müller');await page.getByLabel('Geburtsdatum',{exact:true}).fill('1990-04-03');await page.getByLabel('Mitgliedsnummer (optional)').fill('TEST-123');
 for(const kind of ['pause','epassi','change','confirmation']){
  await page.getByLabel('Vorlage',{exact:true}).selectOption(kind);
  if(kind==='change'){await page.getByLabel('Bisherige Mitgliedschaft',{exact:true}).fill('Basic 12 Monate');await page.getByLabel('Gewünschte Mitgliedschaft',{exact:true}).fill('All-In 24 Monate')}
  const startLabel=kind==='change'?'Gewünschter Wechsel zum':kind==='confirmation'?'Mitglied seit / Beginn':'Ruhezeit ab';
  await page.getByLabel(startLabel,{exact:true}).fill(kind==='confirmation'?'2025-01-01':'2027-01-01');
  if(kind==='pause'||kind==='epassi')await page.getByLabel('Bis einschließlich').fill('2027-01-31');
  if(kind==='pause'){await page.getByLabel('Ergänzung zum Antrag (optional)').fill('Bitte um Prüfung des angegebenen Zeitraums.');await capture('desktop-form')}
  await page.getByRole('button',{name:'Dokument prüfen',exact:true}).click();
  await page.getByRole('heading',{name:'Dokument prüfen & unterschreiben'}).waitFor();
  if(kind==='pause'){
   await page.getByLabel('Jetzt auf dem Bildschirm unterschreiben').check();const box=await page.getByLabel('Unterschriftsfeld für das Mitglied').boundingBox();await page.mouse.move(box.x+20,box.y+55);await page.mouse.down();for(let i=0;i<80;i++)await page.mouse.move(box.x+20+i*3,box.y+45+Math.sin(i/5)*17);await page.mouse.up();
  }
  if(kind==='pause'){
   await page.getByLabel('Mitarbeiter unterschreibt am Bildschirm').check();await page.getByLabel('Vor- und Nachname Mitarbeiter',{exact:true}).fill('Anna Beispiel');
   const canvas=page.getByLabel('Unterschriftsfeld für den Mitarbeiter');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();await page.mouse.move(box.x+15,box.y+40);await page.mouse.down();await page.mouse.move(box.x+120,box.y+70,{steps:10});await page.mouse.up();
  }
  await page.getByRole('checkbox').check();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'PDF herunterladen',exact:true}).click();await (await download).saveAs(`work/document-review/${kind}.pdf`);
  if(kind==='pause'){
   await capture('desktop-review');
   await page.getByRole('button',{name:'Direkt drucken',exact:true}).click();await page.waitForFunction(()=>window.__printed===1);assert.ok((await page.evaluate(()=>window.__printText)).includes('Jürgen Müller'));assert.ok((await page.evaluate(()=>window.__printText)).includes('Anna Beispiel'));assert.ok(!(await page.evaluate(()=>window.__printText)).includes('www.topsports.fitness'));
   printHtml=await page.evaluate(()=>window.__printHtml);const printPage=await context.newPage();await printPage.goto('http://127.0.0.1:4177/print-review');await printPage.pdf({path:'work/document-review/browser-print.pdf',preferCSSPageSize:true,displayHeaderFooter:true,printBackground:true});await printPage.close();
   await page.getByText('Per E-Mail mitgeben',{exact:true}).click();await page.getByLabel('Empfänger-E-Mail').fill('offline@example.invalid');const emailDownload=page.waitForEvent('download');await page.getByRole('button',{name:'E-Mail vorbereiten',exact:true}).click();await (await emailDownload).saveAs('work/document-review/email-attachment.pdf');await page.getByText('PDF noch als Anhang hinzufügen.',{exact:true}).waitFor();await page.waitForTimeout(300);assert.equal(outlook.length,1);assert.equal(new URL(outlook[0]).searchParams.get('to'),'offline@example.invalid');await page.getByText('Per E-Mail mitgeben',{exact:true}).scrollIntoViewIfNeeded();await capture('desktop-email',false);
   for(const p of context.pages())if(p!==page)await p.close();

   await page.setViewportSize({width:390,height:844});await capture('mobile-review');
   await page.locator('.member-output-controls').scrollIntoViewIfNeeded();await capture('mobile-controls',false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1440,height:1100});
  }
  await page.getByRole('button',{name:'Angaben ändern',exact:true}).click();
  if(kind==='pause'){await page.getByRole('button',{name:'Dokument prüfen',exact:true}).click();assert.equal(await page.getByAltText('Gezeichnete Unterschrift des Mitglieds').count(),0);assert.equal(await page.getByAltText('Gezeichnete Unterschrift des Mitarbeiters').count(),0);await page.getByLabel('Auf Papier unterschreiben',{exact:true}).check();await page.getByLabel('Mitarbeiter unterschreibt auf Papier').check();await page.getByRole('button',{name:'Angaben ändern',exact:true}).click()}
 }

 await page.getByLabel('Vorlage',{exact:true}).selectOption('pause');await page.getByLabel('Ruhezeit ab',{exact:true}).fill('2027-01-01');await page.getByLabel('Bis einschließlich').fill('2027-01-31');await page.getByLabel('Ergänzung zum Antrag (optional)').fill(('Zeile\n').repeat(50));await page.getByRole('button',{name:'Dokument prüfen',exact:true}).click();await page.getByRole('checkbox').check();const stressDownload=page.waitForEvent('download');await page.getByRole('button',{name:'PDF herunterladen',exact:true}).click();await (await stressDownload).saveAs('work/document-review/long-input.pdf');await page.getByRole('button',{name:'Direkt drucken',exact:true}).click();await page.waitForFunction(()=>window.__printed===2);printHtml=await page.evaluate(()=>window.__printHtml);const longPrint=await context.newPage();await longPrint.goto('http://127.0.0.1:4177/print-review');await longPrint.pdf({path:'work/document-review/browser-print-long.pdf',preferCSSPageSize:true,displayHeaderFooter:true,printBackground:true});await longPrint.close();await page.getByRole('button',{name:'Angaben ändern',exact:true}).click();
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('Jürgen')),false);
 await page.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Eingaben verwerfen',exact:true}).click();
 await page.getByRole('button',{name:/Dokumente & Anträge/}).click();assert.equal(await page.getByLabel('Vorname',{exact:true}).inputValue(),'');
 await browser.close();console.log('PASS four PDF downloads, signature, print content, signature reset, mobile layout, no outbound writes and cleared personal data.');
})().catch(error=>{console.error(error);process.exit(1)});
