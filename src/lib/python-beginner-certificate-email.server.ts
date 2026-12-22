/** No names, scores, or certificate verification links are included in email. */
export async function sendCertificateEmail(certificateId:string,recipient:{user_id:string;email:string},apiKey:string,send:typeof fetch=fetch) {
 if(!apiKey)throw new Error('Email service not configured');
 const response=await send('https://api.resend.com/emails',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${apiKey}`,'Idempotency-Key':`certificate/${certificateId}/${recipient.user_id}`},body:JSON.stringify({from:'ITLand <reminders@mail.my-itland.com>',to:[recipient.email],subject:'An ITLand certificate is available',text:'A certificate is available in ITLand. Sign in to view it:\n\nhttps://my-itland.com/parent/children\n\nITLand'}),signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw new Error(`Email provider returned status ${response.status}`);
 const body:unknown=await response.json();if(!body||typeof body!=='object'||!('id' in body)||typeof body.id!=='string'||!body.id)throw new Error('Email provider did not return an ID');return body.id;
}
