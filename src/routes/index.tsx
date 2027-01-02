import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep the root address valid while removing the separate promotional page.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard", search: {}, replace: true });
  },
});
