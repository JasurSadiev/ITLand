import { createFileRoute } from "@tanstack/react-router";
import { StudentProgressPage } from "@/components/student-progress-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/student_/progress")({
  head: () => ({ meta: [{ title: "My progress · Student Cabinet · ITLand" }, { name: "description", content: "View your course progress and published teacher reports." }] }),
  component: StudentProgressPage,
});
