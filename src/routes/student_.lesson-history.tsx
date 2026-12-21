import { createFileRoute } from "@tanstack/react-router";
import { StudentLessonHistoryPage } from "@/components/student-lesson-history-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/student_/lesson-history")({
  head: () => ({ meta: [{ title: "Lesson history · Student Cabinet · ITLand" }, { name: "description", content: "View your past lessons and published lesson reports." }] }),
  component: StudentLessonHistoryPage,
});
