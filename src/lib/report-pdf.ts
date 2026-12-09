import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { Database } from '@/integrations/supabase/types';
type Report = Database['public']['Tables']['parent_progress_reports']['Row'];
export function progressReportDocument(report: Report, studentName: string, courses: string[]): TDocumentDefinitions {
  const sections: [string, string | null][] = [
    ['Courses', courses.join(', ')], ['Topics covered', report.topics_covered.join(', ')], ['Skills acquired', report.skills_acquired.join(', ')], ['Projects completed', report.projects_completed.join('\n')], ['Strengths', report.strengths], ['Areas for improvement', report.areas_for_improvement], ['Recommendations', report.recommendations], ['Next learning objectives', report.next_objectives], ['Teacher comments', report.comments],
  ];
  const content: Content[] = [ { text: 'ITLand', style: 'brand' }, { text: 'Student progress report', style: 'title' }, { text: studentName, style: 'student' }, { text: `Cycle ${report.cycle_number} · ${report.conducted_lessons} conducted lessons`, margin: [0,4,0,8] }, { text: `${report.period_start ?? '—'} – ${report.period_end ?? '—'} · ${report.published_at ? 'Published' : 'Private draft'}`, margin: [0,0,0,18] } ];
  for (const [label,value] of sections) if (value) content.push({ stack: [{ text: label, style: 'heading' }, { text: value, margin: [0,4,0,12] }], unbreakable: false });
  return { info: { title: `${studentName} · ITLand progress report`, author: 'ITLand' }, pageSize: 'A4', pageMargins: [48,48,48,48], defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.25 }, styles: { brand: { fontSize: 25, bold: true }, title: { fontSize: 18, margin: [0,8,0,18] }, student: { fontSize: 15, bold: true }, heading: { fontSize: 11, bold: true } }, content, footer: (page, count) => ({ text: `ITLand · Progress report · ${page} / ${count}`, alignment: 'center', fontSize: 8, margin: [0,15,0,0] }) };
}
export async function downloadProgressReport(report: Report, studentName: string, courses: string[]) {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
  pdfMake.addVirtualFileSystem(fonts);
  await pdfMake.createPdf(progressReportDocument(report, studentName, courses)).download(`ITLand-${studentName.replace(/[^\p{L}\p{N} -]/gu, '')}-cycle-${report.cycle_number}.pdf`);
}
