import { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/components/workspace';
import { downloadProgressReport } from '@/lib/report-pdf';
import type { Database } from '@/integrations/supabase/types';
export function ReportDownload({ report }: { report: Database['public']['Tables']['parent_progress_reports']['Row'] }) {
  const { students, courses } = useWorkspace();
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { await downloadProgressReport(report, students.find(s => s.id === report.student_id)?.full_name ?? 'Student', courses.filter(c => report.course_ids.includes(c.id)).map(c => c.name)); } catch { toast.error('Could not create the PDF. Please try again.'); } finally { setBusy(false); } }}><Download className="size-4" />{busy ? 'Preparing PDF…' : 'Download PDF'}</Button>;
}
