import type {DocumentModel} from './member-documents';
import {assetPath} from './cockpit-client';
async function base64File(path:string){const response=await fetch(assetPath(path));if(!response.ok)throw Error('Die Dokument-Schrift konnte nicht geladen werden. Bitte erneut versuchen.');const bytes=new Uint8Array(await response.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary)}
let fontPromise:Promise<[string,string]>|undefined;
async function logoPng(){const img=new Image();img.src=assetPath('/topsports-logo.svg');await img.decode();const canvas=document.createElement('canvas');canvas.width=415;canvas.height=230;canvas.getContext('2d')!.drawImage(img,0,0);return canvas.toDataURL('image/png')}
export async function makeMemberPdf(model:DocumentModel,signature:string|null,employeeSignature:string|null=null,employeeName=''){
 const {jsPDF}=await import('jspdf');
 fontPromise??=Promise.all([base64File('/modules/design-studio/assets/Montserrat-Book.ttf'),base64File('/modules/design-studio/assets/Montserrat-Black.ttf')]).catch(error=>{fontPromise=undefined;throw error});
 const [regular,bold]=await fontPromise,logo=await logoPng();
 const pdf=new jsPDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
 pdf.addFileToVFS('TS-Regular.ttf',regular);pdf.addFont('TS-Regular.ttf','TS','normal');pdf.addFileToVFS('TS-Bold.ttf',bold);pdf.addFont('TS-Bold.ttf','TS','bold');
 pdf.setProperties({title:model.title,creator:'TOP SPORTS Club-Cockpit'});
 let y=53;
 function header(){pdf.setFillColor('#191a1c');pdf.rect(0,0,210,35,'F');pdf.addImage(logo,'PNG',17,3,48,26.6);pdf.setFont('TS','normal');pdf.setFontSize(10);pdf.setTextColor('#ffffff');pdf.text('Club '+model.club,193,20,{align:'right'});pdf.setFillColor('#f9a72b');pdf.rect(0,35,210,2,'F');pdf.setTextColor('#191a1c')}
 function room(height:number){if(y+height>267){pdf.addPage();header();y=49}}
 function text(value:string,size=10,bold=false,gap=5){pdf.setFont('TS',bold?'bold':'normal');pdf.setFontSize(size);const lines=pdf.splitTextToSize(value,176) as string[];const lineHeight=size*.48;for(const line of lines){room(lineHeight);pdf.setFont('TS',bold?'bold':'normal');pdf.setFontSize(size);pdf.text(line,17,y);y+=lineHeight}y+=gap}
 header();text(model.title,19,true,8);text(model.name,12,true,2);text('Geburtsdatum: '+model.birthDate,10,false,1);if(model.memberNumber)text('Mitgliedsnummer: '+model.memberNumber,10,false,1);y+=6;
 for(const [label,value] of model.details){text(label,9,true,1);text(value,10,false,4)}
 y+=3;for(const paragraph of model.paragraphs)text(paragraph,10,false,6);
 room(62);y+=3;text(model.club+', '+model.issuedOn,10,false,3);
 const lineY=y+24;
 if(signature)pdf.addImage(signature,'PNG',17,y,76,21.375);
 if(employeeSignature)pdf.addImage(employeeSignature,'PNG',114,y,76,21.375);
 pdf.setDrawColor('#929292');pdf.setLineWidth(.25);pdf.line(17,lineY,96,lineY);pdf.line(114,lineY,193,lineY);pdf.setFontSize(8);pdf.setFont('TS','normal');pdf.text('Unterschrift Mitglied'+(!model.isApplication?' (optional)':''),17,lineY+5);pdf.text('Unterschrift TOP SPORTS',114,lineY+5);
 if(employeeName.trim())pdf.text(pdf.splitTextToSize(employeeName.trim(),79),114,lineY+10);
 const pages=pdf.getNumberOfPages();
 for(let i=1;i<=pages;i++){pdf.setPage(i);pdf.setDrawColor('#dddddd');pdf.line(17,278,193,278);pdf.setFont('TS','normal');pdf.setFontSize(7);pdf.setTextColor('#555555');pdf.text('TOP SPORTS Fitness GmbH & Co. KG · Storlachstraße 1 · 72760 Reutlingen',17,283);pdf.text(`${i} / ${pages}`,193,288,{align:'right'})}
 return pdf.output('blob');
}
