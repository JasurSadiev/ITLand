import { createFileRoute } from "@tanstack/react-router";
import { ParentChildrenPage } from "@/components/parent-children-page";

// The route generator supplies this path type during the Vite build.
// @ts-ignore -- the checked-in generated route tree may predate this route.
export const Route = createFileRoute("/parent_/children")({
  head: () => ({ meta: [{ title: "My children · ITLand" }, { name: "description", content: "Your linked learners and their latest learning overview." }] }),
  component: ParentChildrenPage,
});
