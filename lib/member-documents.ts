export const documentTemplates = [
 {id:'pause',name:'Mitgliedschaftsruhezeit',description:'Eine befristete Pause der Mitgliedschaft beantragen.'},
 {id:'confirmation',name:'Mitgliedschaftsbestätigung',description:'Für Arbeitgeber, Krankenkasse oder beide.'},
 {id:'epassi',name:'Ruhezeit bei Epassi',description:'Die bestehende Mitgliedschaft während Epassi pausieren.'},
 {id:'change',name:'Vertragsanpassung',description:'Den Wechsel in eine andere Mitgliedschaft beantragen.'},
] as const;
export type DocumentKind=typeof documentTemplates[number]['id'];
export type DocumentText={title:string;body:string};
export type DocumentTexts=Record<DocumentKind,DocumentText>;
export const documentPlaceholders=['mitglied','vorname','nachname','geburtsdatum','mitgliedsnummer','standort','beginn','ende','zeitraum','empfaenger','ausstellungsdatum','bisherige_mitgliedschaft','neue_mitgliedschaft'] as const;
export const defaultDocumentTexts:DocumentTexts={
 pause:{title:'Antrag auf Mitgliedschaftsruhezeit',body:'Hiermit beantrage ich eine befristete Ruhezeit für meine bestehende Mitgliedschaft bei TOP SPORTS.\n\nBitte prüfen Sie meinen Antrag und teilen Sie mir die geltenden Bedingungen sowie mögliche Auswirkungen auf Beiträge und Vertragslaufzeit mit.\n\nDieser Antrag bewirkt noch keine Vertragsänderung. Die beantragte Anpassung wird erst nach Bestätigung durch TOP SPORTS wirksam.'},
 epassi:{title:'Antrag auf Ruhezeit bei Epassi',body:'Aufgrund meiner Mitgliedschaft über Epassi beantrage ich, meine bestehende Mitgliedschaft bei TOP SPORTS für den angegebenen Zeitraum ruhen zu lassen.\n\nEinen Nachweis über die Epassi-Mitgliedschaft reiche ich zur Prüfung beim Club ein.\n\nBitte prüfen Sie meinen Antrag und teilen Sie mir die geltenden Bedingungen sowie mögliche Auswirkungen auf Beiträge und Vertragslaufzeit mit.\n\nDieser Antrag bewirkt noch keine Vertragsänderung. Die beantragte Anpassung wird erst nach Bestätigung durch TOP SPORTS wirksam.'},
 change:{title:'Antrag auf Vertragsanpassung',body:'Hiermit beantrage ich die oben aufgeführte Änderung meiner bestehenden Mitgliedschaft bei TOP SPORTS.\n\nBitte prüfen Sie meinen Änderungswunsch und bestätigen Sie mir den möglichen Wechseltermin sowie die dafür geltenden Beiträge, Leistungen und Vertragslaufzeiten.\n\nDieser Antrag bewirkt noch keine Vertragsänderung. Die beantragte Anpassung wird erst nach Bestätigung durch TOP SPORTS wirksam.'},
 confirmation:{title:'Mitgliedschaftsbestätigung',body:'Hiermit bestätigen wir, dass {{mitglied}} im TOP SPORTS Fitnessclub {{standort}} {{zeitraum}}.\n\nDiese Bescheinigung wird auf Wunsch des Mitglieds zur Vorlage {{empfaenger}} ausgestellt.\n\nBestätigt wird die Mitgliedschaft. Eine Aussage über einzelne Trainingsteilnahmen, geleistete Zahlungen oder einen Erstattungsanspruch ist damit nicht verbunden.'},
};
export function documentTextError(text:DocumentText){
 if(!text.title.trim()||text.title.length>120||/[\r\n{}]/.test(text.title))return 'Überschrift: 1–120 Zeichen, ohne Zeilenumbrüche oder Platzhalter.';
 if(!text.body.trim()||text.body.length>4000)return 'Dokumenttext: 1–4.000 Zeichen.';
 const remaining=text.body.replace(/\{\{([a-z_]+)\}\}/g,(token,key)=>documentPlaceholders.includes(key)?'':token);
 if(/[{}]/.test(remaining))return 'Unbekannter Platzhalter. Bitte einen der angebotenen Platzhalter verwenden.';
 return '';
}
export type DocumentInput={kind:DocumentKind;clubId:string;firstName:string;lastName:string;birthDate:string;memberNumber:string;issuedOn:string;start:string;end:string;confirmationPeriod:'active'|'period';recipient:'employer'|'insurance'|'both';currentTariff:string;newTariff:string;reason:string};
export type DocumentModel={title:string;club:string;issuedOn:string;name:string;birthDate:string;memberNumber:string;paragraphs:string[];details:[string,string][];isApplication:boolean};
export const documentDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split('-').reverse().join('.'):'—';
export function validDocumentDate(v:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v&&v>='1900-01-01'&&v<='2100-12-31'}
export function documentErrors(d:DocumentInput,clubIds:string[],today:string):string[]{
 const errors:string[]=[];
 if(!documentTemplates.some(t=>t.id===d.kind))errors.push('Bitte eine Vorlage auswählen.');
 if(!clubIds.includes(d.clubId))errors.push('Bitte den ausstellenden Standort auswählen.');
 if(!d.firstName.trim()||!d.lastName.trim()||d.firstName.length>60||d.lastName.length>60)errors.push('Bitte Vor- und Nachnamen angeben (je höchstens 60 Zeichen).');
 if(!validDocumentDate(d.birthDate)||d.birthDate>today)errors.push('Bitte ein gültiges Geburtsdatum angeben.');
 if(!validDocumentDate(d.issuedOn)||d.issuedOn>today)errors.push('Bitte ein gültiges Ausstellungsdatum bis heute angeben.');
 if(validDocumentDate(d.birthDate)&&validDocumentDate(d.issuedOn)&&d.birthDate>d.issuedOn)errors.push('Das Geburtsdatum muss vor dem Ausstellungsdatum liegen.');
 if(!validDocumentDate(d.start))errors.push('Bitte einen gültigen Beginn angeben.');
 if(validDocumentDate(d.birthDate)&&validDocumentDate(d.start)&&d.start<d.birthDate)errors.push('Der Beginn muss nach dem Geburtsdatum liegen.');
 if(d.kind==='confirmation'&&d.start>d.issuedOn)errors.push('Der bestätigte Beginn darf nicht nach dem Ausstellungsdatum liegen.');
 if(d.kind==='pause'||d.kind==='epassi'||(d.kind==='confirmation'&&d.confirmationPeriod==='period')){
  if(!validDocumentDate(d.end)||d.end<d.start)errors.push('Bitte ein gültiges Ende angeben, das nicht vor dem Beginn liegt.');
  if(d.kind==='confirmation'&&d.end>d.issuedOn)errors.push('Ein bestätigter Zeitraum darf nicht in der Zukunft enden.');
 }
 if(d.kind==='confirmation'&&(!['active','period'].includes(d.confirmationPeriod)||!['employer','insurance','both'].includes(d.recipient)))errors.push('Bitte Zeitraum und Empfänger auswählen.');
 if(d.kind==='change'&&(!d.currentTariff.trim()||!d.newTariff.trim()||d.currentTariff.length>80||d.newTariff.length>80))errors.push('Bitte bisherige und gewünschte Mitgliedschaft angeben.');
 if(d.kind==='change'&&d.currentTariff.trim().toLowerCase()===d.newTariff.trim().toLowerCase())errors.push('Die gewünschte Mitgliedschaft muss sich von der bisherigen unterscheiden.');
 if(d.memberNumber.length>40||d.reason.length>300)errors.push('Mitgliedsnummer oder Ergänzung ist zu lang.');
 return errors;
}
export function createDocumentModel(d:DocumentInput,club:string,texts:DocumentTexts=defaultDocumentTexts):DocumentModel{
 const application=d.kind!=='confirmation',details:[string,string][]=[];
 if(d.kind==='confirmation')details.push([d.confirmationPeriod==='active'?'Mitglied seit':'Bestätigter Zeitraum',documentDate(d.start)+(d.confirmationPeriod==='period'?' bis '+documentDate(d.end):'')]);
 else if(d.kind==='change')details.push(['Bisherige Mitgliedschaft',d.currentTariff.trim()],['Gewünschte Mitgliedschaft',d.newTariff.trim()],['Gewünschter Wechsel zum',documentDate(d.start)]);
 else details.push(['Beantragte Ruhezeit',documentDate(d.start)+' bis '+documentDate(d.end)]);
 if(d.reason.trim()&&application)details.push(['Ergänzung zum Antrag',d.reason.trim()]);
 const chosen=texts[d.kind]||defaultDocumentTexts[d.kind];
 const values:Record<typeof documentPlaceholders[number],string>={mitglied:d.firstName.trim()+' '+d.lastName.trim(),vorname:d.firstName.trim(),nachname:d.lastName.trim(),geburtsdatum:documentDate(d.birthDate),mitgliedsnummer:d.memberNumber.trim()||'—',standort:club||'—',beginn:documentDate(d.start),ende:documentDate(d.end),zeitraum:d.kind!=='confirmation'?(d.kind==='change'?documentDate(d.start):documentDate(d.start)+' bis '+documentDate(d.end)):d.confirmationPeriod==='active'?`seit dem ${documentDate(d.start)} aktives Mitglied ist`:`im Zeitraum vom ${documentDate(d.start)} bis zum ${documentDate(d.end)} Mitglied war`,empfaenger:d.recipient==='employer'?'beim Arbeitgeber':d.recipient==='insurance'?'bei der Krankenkasse':'beim Arbeitgeber und bei der Krankenkasse',ausstellungsdatum:documentDate(d.issuedOn),bisherige_mitgliedschaft:d.currentTariff.trim()||'—',neue_mitgliedschaft:d.newTariff.trim()||'—'};
 const body=chosen.body.replace(/\{\{([a-z_]+)\}\}/g,(token,key)=>values[key as keyof typeof values]??token);
 return {title:chosen.title,club,issuedOn:documentDate(d.issuedOn),name:values.mitglied,birthDate:values.geburtsdatum,memberNumber:d.memberNumber.trim(),paragraphs:body.split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean),details,isApplication:application};
}
