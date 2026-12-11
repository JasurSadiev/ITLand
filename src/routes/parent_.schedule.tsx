import { createFileRoute } from "@tanstack/react-router";
import { ParentSchedulePage } from "@/components/parent-schedule-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/parent_/schedule")({
  head: () => ({ meta: [{ title: "Schedule · ITLand" }, { name: "description", content: "Your children's upcoming and previous lessons." }] }),
  component: ParentSchedulePage,
});
