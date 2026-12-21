export type AssessmentEmail = { id: string; claim_token: string; recipient: string; variant: 'parent' };

/** The email never includes the student's name, scores, feedback, or answer key. */
export async function sendAssessmentEmail(item: AssessmentEmail, apiKey: string, send: typeof fetch = fetch): Promise<string> {
  if (!apiKey) throw new Error('Email service not configured');
  if (item.variant !== 'parent') throw new Error('Result emails are only sent to parents');
  const destination = 'https://my-itland.com/parent/progress-reports';
  const response = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, 'Idempotency-Key': `assessment-result/${item.id}` },
    body: JSON.stringify({ from: 'ITLand <reminders@mail.my-itland.com>', to: [item.recipient], subject: 'Your ITLand test result is ready', text: `A test result is ready in ITLand. Sign in to see the details:\n\n${destination}\n\nITLand` }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Email provider returned status ${response.status}`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('id' in data) || typeof data.id !== 'string' || !data.id) throw new Error('Email provider did not return an ID');
  return data.id;
}

/** Test messages go only to the authenticated teacher's verified login email. */
export async function sendAssessmentTestEmail(id: string, recipient: string, apiKey: string, send: typeof fetch = fetch): Promise<string> {
 if(!apiKey)throw new Error('Email service not configured');
 const response=await send('https://api.resend.com/emails',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${apiKey}`,'Idempotency-Key':`assessment-test/${id}`},body:JSON.stringify({from:'ITLand <reminders@mail.my-itland.com>',to:[recipient],subject:'ITLand test result email check',text:'This is a test of ITLand result email delivery. No student information is included.\n\nhttps://my-itland.com/courses\n\nITLand'}),signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw new Error(`Email provider returned status ${response.status}`);
 const data:unknown=await response.json();
 if(!data || typeof data!=='object' || !('id' in data) || typeof data.id!=='string' || !data.id)throw new Error('Email provider did not return an ID');
 return data.id;
}
