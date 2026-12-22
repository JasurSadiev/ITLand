import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '@/components/app-shell';
import { TeacherPythonCertificates } from '@/components/python-beginner-certificates';
// @ts-ignore Generated route map may predate this route.
export const Route=createFileRoute('/certificates')({head:()=>({meta:[{title:'Issue certificates · ITLand'},{name:'robots',content:'noindex,nofollow'}]}),component:()=> <AppShell title="Certificates"><TeacherPythonCertificates/></AppShell>});
