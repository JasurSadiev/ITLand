import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/components/workspace';
import { getPythonTestGuide, savePythonTestGuide } from '@/lib/python-beginner-test-guides.functions';
import { getAssessmentTemplate, listAssessmentTemplates } from '@/lib/course-assessments.functions';
import { practicalCriteriaForTest } from '@/lib/course-assessment-content';
import { isPythonGuideForTest, pythonGuideDocument, sanitizePythonGuide } from '@/lib/sanitize-python-guide';
import type { PythonMilestone } from '@/lib/python-beginner-course';

const base='/courses/python-beginner';
const titleFor=(n:number)=>`Python Beginner · Test ${n}`;
type PrivateTemplate = {title:string;instructions:string;questions:{prompt:string;options:string[];correct:number}[]};

export function PythonTestPage({milestone,guide}:{milestone:PythonMilestone;guide:boolean}) {
 const {session,role}=useWorkspace();
 // The app route is teacher-only too, but do not mount guide data fetching without an authenticated teacher.
 if(guide && (!session || role!=='admin')) return <div role="alert">This teacher guide is not available to your account.</div>;
 if(guide) return <TeacherTestGuide key={milestone.number} number={milestone.number}/>;
 return <div className="max-w-4xl space-y-6"><a href={base} className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4"/>Back to course</a>
  <header><p className="text-xs font-bold uppercase tracking-wider text-primary">Python Beginner · Milestone {String(milestone.number).padStart(2,'0')}</p><h1 className="mt-2 font-display text-3xl font-bold">Test {milestone.number}</h1><p className="mt-2 text-sm text-muted-foreground">{milestone.subtitle}</p></header>
  <section className="rounded-2xl border bg-card p-5 shadow-soft"><h2 className="font-display text-lg font-bold">Test overview</h2><p className="mt-2 text-sm leading-relaxed">{milestone.test}</p>{milestone.number<=2?<><p className="mt-3 text-sm text-muted-foreground">Theory is completed individually online. The practical project is presented to the teacher for review. Scores are separate.</p><a href="/courses#course-tests" className="mt-4 inline-block text-sm font-semibold text-primary underline">Manage Test {milestone.number}</a></>:<p className="mt-3 text-sm text-muted-foreground">This test is still being developed and cannot be assigned yet.</p>}</section>
  {session && role==='admin' && <section className="rounded-2xl border bg-card p-5 shadow-soft"><h2 className="flex items-center gap-2 font-display text-lg font-bold"><LockKeyhole className="size-4"/>Teacher guide</h2><p className="mt-2 text-sm text-muted-foreground">Private teaching notes and model answers, available only to teachers.</p><a href={`${base}?test=${milestone.number}&guide=1`} className="mt-4 inline-block text-sm font-semibold text-primary underline">Open Test {milestone.number} teacher guide</a></section>}
 </div>;
}

function TeacherTestGuide({number}:{number:number}) {
 const {session}=useWorkspace();const get=useServerFn(getPythonTestGuide);const save=useServerFn(savePythonTestGuide);const list=useServerFn(listAssessmentTemplates);const getTemplate=useServerFn(getAssessmentTemplate);
 const [source,setSource]=useState<string|null>(null);const [frame,setFrame]=useState('');const [pending,setPending]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [template,setTemplate]=useState<PrivateTemplate|null>(null);const [templateError,setTemplateError]=useState('');const revision=useRef(0);
 const load=useCallback(async()=>{const request=++revision.current;setError('');setTemplateError('');setLoading(true);
  const [guideResult,templatesResult]=await Promise.allSettled([get({data:{number}}),list()]);if(request!==revision.current)return;
  if(guideResult.status==='fulfilled'){setSource(guideResult.value);setFrame(guideResult.value?pythonGuideDocument(sanitizePythonGuide(guideResult.value)):'')}else setError(guideResult.reason instanceof Error?guideResult.reason.message:'Could not load the guide');
  if(templatesResult.status==='rejected')setTemplateError('Could not load the private test.');
  else {const match=templatesResult.value.find(t=>t.title===titleFor(number));if(match){try{const value=await getTemplate({data:{id:match.id}});if(request!==revision.current)return;setTemplate(value)}catch{if(request!==revision.current)return;setTemplateError('Could not load the private test.')}}}
  if(request===revision.current)setLoading(false);
 },[get,list,getTemplate,number]);
 useEffect(()=>{setSource(null);setFrame('');setTemplate(null);setPending(null);setLoading(true);if(session)void load();return()=>{revision.current++}},[session?.user.id,load]);
 const selectFile=async(file:File|undefined)=>{setError('');setNotice('');setPending(null);if(!file)return;if(file.size>200000){setError('The guide file is too large (maximum 200 KB).');return}try{const text=await file.text();if(!isPythonGuideForTest(text,number))throw new Error(`Choose the teacher guide HTML for Test ${String(number).padStart(2,'0')}.`);setPending(text)}catch(e){setError(e instanceof Error?e.message:'Could not read the guide')}};
 const saveGuide=async()=>{if(!pending)return;setBusy(true);setError('');setNotice('');try{await save({data:{number,body:pending}});setPending(null);await load();setNotice('Teacher guide saved privately.')}catch(e){setError(e instanceof Error?e.message:'Could not save the guide')}finally{setBusy(false)}};
 const criteria=practicalCriteriaForTest(titleFor(number));
 return <div className="max-w-6xl space-y-6"><a href={`${base}?test=${number}`} className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4"/>Back to Test {number}</a><header><p className="text-xs font-bold uppercase tracking-wider text-primary">Private · Teacher only</p><h1 className="mt-2 font-display text-3xl font-bold">Test {number} teacher guide</h1><p className="mt-2 text-sm text-muted-foreground">Do not share model answers or the theory key with students.</p></header>
  <section className="rounded-2xl border bg-card p-5 shadow-soft"><h2 className="font-display text-lg font-bold">Teaching notes and practical model</h2>{loading?<p role="status" className="mt-3 text-sm">Loading private guide…</p>:error?null:source?<iframe title={`Test ${number} teacher guide`} sandbox="" referrerPolicy="no-referrer" srcDoc={frame} className="mt-4 h-[75vh] w-full rounded-xl border bg-white"/>:<p className="mt-3 text-sm text-muted-foreground">No teaching notes have been imported for this test yet.</p>}
   <div className="mt-5 border-t pt-4"><label htmlFor="test-guide-upload" className="block text-sm font-semibold">{source?'Replace guide':'Import guide'} · HTML file</label><p className="mt-1 text-xs text-muted-foreground">The existing guide is replaced only when you select Save.</p><input id="test-guide-upload" type="file" accept=".html,text/html" className="mt-3 block max-w-full text-sm" onChange={e=>void selectFile(e.target.files?.[0])} disabled={busy}/>{pending && <div className="mt-3 flex gap-3"><Button onClick={()=>void saveGuide()} disabled={busy}>{source?'Replace private guide':'Save private guide'}</Button><Button variant="outline" onClick={()=>setPending(null)} disabled={busy}>Cancel</Button></div>}{notice && <p role="status" className="mt-3 text-sm text-primary">{notice}</p>}{error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}</div></section>
  {criteria && <section className="rounded-2xl border bg-card p-5 shadow-soft"><h2 className="font-display text-lg font-bold">Practical review criteria</h2><p className="mt-2 text-sm text-muted-foreground">Score each criterion 2 (implemented), 1 (partly implemented), or 0 (not implemented). Add feedback, strengths and next steps.</p><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{criteria.map(c=><li key={c}>{c}</li>)}</ol></section>}
  <section className="rounded-2xl border bg-card p-5 shadow-soft"><h2 className="font-display text-lg font-bold">Private theory questions and key</h2>{templateError?<p role="alert" className="mt-3 text-sm text-destructive">{templateError}</p>:loading?<p className="mt-3 text-sm">Loading private test…</p>:template?<><h3 className="mt-4 font-semibold">Practical instructions</h3><p className="mt-2 whitespace-pre-wrap text-sm">{template.instructions}</p><ol className="mt-4 list-decimal space-y-4 pl-5 text-sm">{template.questions.map((q,i)=><li key={i}><p className="font-semibold">{q.prompt}</p><ul>{q.options.map((o,j)=><li key={j}>{String.fromCharCode(65+j)}. {o}{j===q.correct?' · Correct':''}</li>)}</ul></li>)}</ol></>:<p className="mt-3 text-sm text-muted-foreground">This test has not been created yet.</p>}</section>
 </div>;
}
