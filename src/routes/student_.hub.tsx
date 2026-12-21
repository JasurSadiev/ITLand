import { createFileRoute } from "@tanstack/react-router";
import { StudentHubPage } from "@/components/student-hub-page";
// @ts-ignore -- generated route tree may predate this route
export const Route = createFileRoute("/student_/hub")({ head: () => ({ meta: [{ title: "ITLand Hub · ITLand" }] }), component: StudentHubPage });
