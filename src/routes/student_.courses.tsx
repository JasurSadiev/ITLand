import { createFileRoute } from "@tanstack/react-router";
import { StudentCoursesPage } from "@/components/student-courses-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/student_/courses")({
  head: () => ({ meta: [{ title: "My courses · Student Cabinet · ITLand" }, { name: "description", content: "View your enrolled courses and progress." }] }),
  component: StudentCoursesPage,
});
