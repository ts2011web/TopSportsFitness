export function buildDocumentEmailUrl(to:string,subject:string,body:string){
 const address=to.trim();
 if(address.length>254||!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(address))throw Error('Bitte eine gültige Empfänger-E-Mail-Adresse eingeben.');
 if(!subject.trim()||subject.length>160||/[\r\n]/.test(subject)||!body.trim()||body.length>700)throw Error('Bitte Betreff und Nachricht prüfen (maximal 700 Zeichen).');
 return 'https://outlook.office.com/mail/deeplink/compose?to='+encodeURIComponent(address)+'&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}
export const documentMailBody=(title:string,club:string)=>`Guten Tag,\n\nanbei erhalten Sie das Dokument „${title}“.\n\nBei Fragen stehen wir Ihnen gerne zur Verfügung.\n\nFreundliche Grüße\nIhr TOP SPORTS Team ${club}`;
export const clubMailbox=(clubId:string)=>['echterdingen','reutlingen','leinfelden','kornwestheim','nuertingen','degerloch'].includes(clubId)?clubId+'@topsports-fitness.de':'';
