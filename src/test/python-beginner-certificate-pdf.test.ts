import { describe, expect, it } from 'vitest';
import { certificateVerificationUrl, pythonBeginnerCertificateDocument, type PythonCertificate } from '@/lib/python-beginner-certificate-pdf';
const example:PythonCertificate={id:'123e4567-e89b-42d3-a456-426614174000',recipient_name:'Fictional Learner',teacher_name:'Fictional Teacher',completed_on:'2026-01-31',issued_at:'2026-02-01T10:00:00Z',revoked_at:null};
describe('Python Beginner certificate PDF',()=>{
 it('renders the verification URL at the top and only approved certificate details',()=>{const doc=pythonBeginnerCertificateDocument(example);expect(doc.pageOrientation).toBe('landscape');expect(doc.pageSize).toBe('A4');const content=JSON.stringify(doc.content);expect(content).toContain(certificateVerificationUrl(example.id));expect(content).toContain('Fictional Learner');expect(content).toContain('Fictional Teacher');expect(content).toContain('31 January 2026');expect(content).toContain('Lists');expect(content).not.toMatch(/theory_score|practical_score/)});
 it('refuses revoked and invalid certificates',()=>{expect(()=>pythonBeginnerCertificateDocument({...example,revoked_at:'2026-02-02'})).toThrow(/revoked/);expect(()=>pythonBeginnerCertificateDocument({...example,id:'bad/id'})).toThrow(/identifier/);expect(()=>pythonBeginnerCertificateDocument({...example,completed_on:'2026-02-30'})).toThrow(/date/)});
});
