export const documentTemplates = [
 {id:'pause',name:'Mitgliedschaftsruhezeit',description:'Eine befristete Pause der Mitgliedschaft beantragen.'},
 {id:'confirmation',name:'Mitgliedschaftsbestätigung',description:'Für Arbeitgeber, Krankenkasse oder beide.'},
 {id:'epassi',name:'Ruhezeit bei Epassi',description:'Die bestehende Mitgliedschaft während Epassi pausieren.'},
 {id:'change',name:'Vertragsanpassung',description:'Den Wechsel in eine andere Mitgliedschaft beantragen.'},
] as const;
export type DocumentKind=typeof documentTemplates[number]['id'];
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
export function createDocumentModel(d:DocumentInput,club:string):DocumentModel{
 const application=d.kind!=='confirmation',details:[string,string][]=[],paragraphs:string[]=[];
 let title='Antrag auf Mitgliedschaftsruhezeit';
 if(d.kind==='confirmation'){
  title='Mitgliedschaftsbestätigung';
  const period=d.confirmationPeriod==='active'?`seit dem ${documentDate(d.start)} aktives Mitglied ist`:`im Zeitraum vom ${documentDate(d.start)} bis zum ${documentDate(d.end)} Mitglied war`;
  paragraphs.push(`Hiermit bestätigen wir, dass ${d.firstName.trim()} ${d.lastName.trim()} im TOP SPORTS Fitnessclub ${club} ${period}.`);
  const recipient=d.recipient==='employer'?'beim Arbeitgeber':d.recipient==='insurance'?'bei der Krankenkasse':'beim Arbeitgeber und bei der Krankenkasse';
  paragraphs.push(`Diese Bescheinigung wird auf Wunsch des Mitglieds zur Vorlage ${recipient} ausgestellt.`);
  paragraphs.push('Bestätigt wird die Mitgliedschaft. Eine Aussage über einzelne Trainingsteilnahmen, geleistete Zahlungen oder einen Erstattungsanspruch ist damit nicht verbunden.');
  details.push([d.confirmationPeriod==='active'?'Mitglied seit':'Bestätigter Zeitraum',documentDate(d.start)+(d.confirmationPeriod==='period'?' bis '+documentDate(d.end):'')]);
 }else if(d.kind==='change'){
  title='Antrag auf Vertragsanpassung';
  paragraphs.push('Hiermit beantrage ich die oben aufgeführte Änderung meiner bestehenden Mitgliedschaft bei TOP SPORTS.');
  details.push(['Bisherige Mitgliedschaft',d.currentTariff.trim()],['Gewünschte Mitgliedschaft',d.newTariff.trim()],['Gewünschter Wechsel zum',documentDate(d.start)]);
  paragraphs.push('Bitte prüfen Sie meinen Änderungswunsch und bestätigen Sie mir den möglichen Wechseltermin sowie die dafür geltenden Beiträge, Leistungen und Vertragslaufzeiten.');
 }else{
  if(d.kind==='epassi')title='Antrag auf Ruhezeit bei Epassi';
  paragraphs.push(d.kind==='epassi'?'Aufgrund meiner Mitgliedschaft über Epassi beantrage ich, meine bestehende Mitgliedschaft bei TOP SPORTS für den nachfolgend genannten Zeitraum ruhen zu lassen.':'Hiermit beantrage ich eine befristete Ruhezeit für meine bestehende Mitgliedschaft bei TOP SPORTS.');
  details.push(['Beantragte Ruhezeit',documentDate(d.start)+' bis '+documentDate(d.end)]);
  if(d.kind==='epassi')paragraphs.push('Einen Nachweis über die Epassi-Mitgliedschaft reiche ich zur Prüfung beim Club ein.');
  paragraphs.push('Bitte prüfen Sie meinen Antrag und teilen Sie mir die geltenden Bedingungen sowie mögliche Auswirkungen auf Beiträge und Vertragslaufzeit mit.');
 }
 if(application)paragraphs.push('Dieser Antrag bewirkt noch keine Vertragsänderung. Die beantragte Anpassung wird erst nach Bestätigung durch TOP SPORTS wirksam.');
 if(d.reason.trim()&&application)details.push(['Ergänzung zum Antrag',d.reason.trim()]);
 return {title,club,issuedOn:documentDate(d.issuedOn),name:d.firstName.trim()+' '+d.lastName.trim(),birthDate:documentDate(d.birthDate),memberNumber:d.memberNumber.trim(),paragraphs,details,isApplication:application};
}
