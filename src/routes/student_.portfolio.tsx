import { createFileRoute } from "@tanstack/react-router";
import { PortfolioPage } from "@/components/portfolio-page";
// The generated route tree will include this route at build time.
// @ts-ignore -- generated route tree may predate this route
export const Route = createFileRoute("/student_/portfolio")({ head: () => ({ meta: [{ title: "My portfolio · ITLand" }] }), component: () => <PortfolioPage variant="student" /> });
