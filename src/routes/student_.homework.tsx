import { createFileRoute } from "@tanstack/react-router";
import { StudentHomeworkPage } from "@/components/student-homework-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/student_/homework")({
  head: () => ({ meta: [{ title: "Homework · Student Cabinet · ITLand" }, { name: "description", content: "View assignments, submit your work and read teacher feedback." }] }),
  component: StudentHomeworkPage,
});
