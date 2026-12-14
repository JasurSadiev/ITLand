import { createFileRoute } from "@tanstack/react-router";
import { StudentSchedulePage } from "@/components/student-schedule-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/student_/schedule")({
  head: () => ({ meta: [{ title: "My schedule · Student Cabinet · ITLand" }, { name: "description", content: "See your upcoming lessons and classroom links." }] }),
  component: StudentSchedulePage,
});
