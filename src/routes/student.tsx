import { createFileRoute } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { useWorkspace } from "@/components/workspace";
import { formatDate, formatTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { FamilyLearning } from "@/components/family-learning";

export const Route = createFileRoute("/student")({ head: () => ({ meta: [{ title: "Student Cabinet · ITLand" }, { name: "description", content: "Your lessons, courses, homework, learning progress, and latest teacher feedback." }, { property: "og:title", content: "Student Cabinet · ITLand" }, { property: "og:description", content: "Everything you need for your next ITLand learning step." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: StudentCabinet });

function StudentCabinet() {
  const { students, lessons, courses, courseProgress, balances, session, role } = useWorkspace();
  const student = students.find((item) => item.profile_id === session?.user.id);
  const upcoming = lessons.filter((lesson) => lesson.student_id === student?.id && lesson.status === "upcoming").sort((a,b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const next = upcoming[0];
  return <FamilyShell variant="student"><h1 className="font-display text-3xl font-bold">{student?.full_name ?? "My learning"}</h1><section className="mt-7 border-y py-6"><h2 className="font-display text-xl font-bold">Your next lesson</h2>{next ? <div className="mt-4 space-y-3"><p className="font-bold">{courses.find((course) => course.id === next.course_id)?.name}</p><p className="text-sm text-muted-foreground">{formatDate(next.scheduled_start_at)} · {formatTime(next.scheduled_start_at)}</p>{next.meeting_link && <Button asChild><a href={next.meeting_link} target="_blank" rel="noopener noreferrer"><Play className="size-4" />Join classroom</a></Button>}</div> : <p className="mt-3 text-muted-foreground">No upcoming lesson.</p>}</section><div className="mt-6 flex flex-wrap gap-8"><p>Course progress <strong>{courseProgress[student?.id ?? ""] ?? 0}%</strong></p><p>Lessons remaining <strong>{balances[student?.id ?? ""] ?? 0}</strong></p><p>Conducted lessons <strong>{lessons.filter((lesson) => lesson.student_id === student?.id && lesson.status === "conducted").length}</strong></p></div>{student && <FamilyLearning studentId={student.id} canSubmit={role === "student"} />}</FamilyShell>;
}
