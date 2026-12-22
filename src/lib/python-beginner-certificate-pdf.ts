import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import regularFontUrl from '@/assets/certificate-fonts/DejaVuSerif.ttf?url';
import boldFontUrl from '@/assets/certificate-fonts/DejaVuSerif-Bold.ttf?url';

export type PythonCertificate = {
 id: string;
 recipient_name: string;
 teacher_name: string;
 completed_on: string;
 issued_at: string;
 revoked_at: string | null;
};
const ink='#263e6b', gold='#c6a356';
export function certificateVerificationUrl(id:string) {
 if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid certificate identifier');
 return `https://my-itland.com/verify/${id}`;
}
function dateLabel(value:string) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Invalid completion date');
 const date=new Date(`${value}T00:00:00Z`);
 if(Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==value)throw new Error('Invalid completion date');
 return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date);
}
/** Contains only the authorised snapshot, never theory or practical marks. */
export function pythonBeginnerCertificateDocument(certificate:PythonCertificate):TDocumentDefinitions {
 if(certificate.revoked_at)throw new Error('A revoked certificate cannot be downloaded');
 const link=certificateVerificationUrl(certificate.id), date=dateLabel(certificate.completed_on);
 const nameSize=certificate.recipient_name.length>65?18:certificate.recipient_name.length>38?23:30;
 return {
  info:{title:'Python Beginner · Certificate of Completion',author:'ITLand'},pageSize:'A4',pageOrientation:'landscape',pageMargins:[72,55,72,48],
  defaultStyle:{font:'CertificateSerif',fontSize:12,color:'#18212d',alignment:'center'},
  background:()=>({canvas:[
   {type:'rect',x:38,y:34,w:766,h:527,lineWidth:1,lineColor:'#a8b5c9'},
   {type:'rect',x:45,y:41,w:752,h:513,lineWidth:0.5,lineColor:'#c5cedb'},
   {type:'polyline',points:[{x:0,y:0},{x:192,y:0},{x:0,y:151},{x:0,y:0}],color:ink,lineColor:ink},
   {type:'polyline',points:[{x:0,y:128},{x:161,y:0},{x:170,y:0},{x:0,y:137},{x:0,y:128}],color:gold,lineColor:gold},
   {type:'polyline',points:[{x:842,y:595},{x:650,y:595},{x:842,y:444},{x:842,y:595}],color:ink,lineColor:ink},
   {type:'polyline',points:[{x:842,y:467},{x:681,y:595},{x:672,y:595},{x:842,y:458},{x:842,y:467}],color:gold,lineColor:gold},
  ]}),
  content:[
   {text:[{text:'VERIFY  ',bold:true},{text:link,link,decoration:'underline'}],font:'Roboto',fontSize:8,color:ink,margin:[0,0,0,24]},
   {text:'Certificate of Completion',fontSize:31,bold:true,color:ink,margin:[0,0,0,10]},
   {text:'This certificate is presented to',fontSize:14,margin:[0,0,0,13]},
   {text:certificate.recipient_name,fontSize:nameSize,bold:true,color:ink,margin:[0,0,0,15]},
   {text:'for completing the Python Beginner course at ITLand',fontSize:15,margin:[0,0,0,17]},
   {text:'Python fundamentals  ·  Decisions  ·  Loops  ·  Lists  ·  Dictionaries  ·  Functions',fontSize:10,margin:[0,0,0,7]},
   {text:'Featured projects: Mini Calculator  ·  Text Analyzer  ·  Personal Capstone',fontSize:10,margin:[0,0,0,29]},
   {columns:[
     {stack:[{text:'ITLand',bold:true,color:gold,fontSize:18},{text:'Coding school',font:'Roboto',fontSize:8,color:'#6b7280'}]},
     {stack:[{text:certificate.teacher_name,fontSize:11,bold:true},{text:'Teacher',font:'Roboto',fontSize:8,color:'#6b7280',margin:[0,4,0,0]}]},
     {stack:[{text:date,fontSize:11,bold:true},{text:'Completion date',font:'Roboto',fontSize:8,color:'#6b7280',margin:[0,4,0,0]}]},
   ],columnGap:16,margin:[0,0,0,15]},
   {text:`Certificate no. ${certificate.id}`,font:'Roboto',fontSize:8,color:'#5f6b7b'},
  ],
 };
}
function base64(bytes:Uint8Array) { let text=''; for(let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192)); return btoa(text); }
export async function downloadPythonBeginnerCertificate(certificate:PythonCertificate) {
 const document=pythonBeginnerCertificateDocument(certificate);
 const [{default:pdfMake},{default:roboto},regular,bold]=await Promise.all([import('pdfmake/build/pdfmake'),import('pdfmake/build/vfs_fonts'),fetch(regularFontUrl),fetch(boldFontUrl)]);
 if(!regular.ok||!bold.ok)throw new Error('Could not load certificate fonts');
 pdfMake.addVirtualFileSystem(roboto);
 pdfMake.addVirtualFileSystem({'CertificateSerif.ttf':base64(new Uint8Array(await regular.arrayBuffer())),'CertificateSerif-Bold.ttf':base64(new Uint8Array(await bold.arrayBuffer()))});
 pdfMake.addFonts({CertificateSerif:{normal:'CertificateSerif.ttf',bold:'CertificateSerif-Bold.ttf',italics:'CertificateSerif.ttf',bolditalics:'CertificateSerif-Bold.ttf'}});
 await pdfMake.createPdf(document).download(`ITLand-Python-Beginner-${certificate.id}.pdf`);
}
