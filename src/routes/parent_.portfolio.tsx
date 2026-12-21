import { createFileRoute } from "@tanstack/react-router";
import { PortfolioPage } from "@/components/portfolio-page";
// @ts-ignore -- generated route tree may predate this route
export const Route = createFileRoute("/parent_/portfolio")({ head: () => ({ meta: [{ title: "Student portfolios · ITLand" }] }), component: () => <PortfolioPage variant="parent" /> });
