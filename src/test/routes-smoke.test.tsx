import { describe, expect, it, beforeEach } from "vitest";
import { render, waitFor, cleanup } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";
import { routeTree } from "@/routeTree.gen";
import { Route as rootRoute } from "@/routes/__root";

// The root route renders <html>/<body> for SSR; jsdom cannot mount that inside a div.
(rootRoute.options as { shellComponent?: unknown }).shellComponent = ({
  children,
}: {
  children: React.ReactNode;
}) => <>{children}</>;
import { actions, hydrateStore, resetDemo } from "@/lib/store";
import type { Role } from "@/lib/types";

const cases: [Role, string][] = [
  ["student", "/student"],
  ["student", "/student/resume"],
  ["student", "/student/builder"],
  ["student", "/student/jobs"],
  ["student", "/student/applications"],
  ["student", "/student/tests"],
  ["student", "/student/events"],
  ["student", "/profile"],
  ["student", "/announcements"],
  ["student", "/notifications"],
  ["hr", "/hr"],
  ["hr", "/profile"],
  ["placement", "/placement"],
  ["admin", "/admin"],
  ["admin", "/announcements"],
];

describe("every workspace page renders without crashing", () => {
  beforeEach(() => {
    cleanup();
    resetDemo();
    hydrateStore();
  });
  for (const [role, path] of cases) {
    it(`${role} → ${path}`, async () => {
      actions.signInDemo(role);
      const router = createRouter({
        routeTree,
        history: createMemoryHistory({ initialEntries: [path] }),
        context: { queryClient: new QueryClient() },
      });
      render(<RouterProvider router={router} />);
      await waitFor(() => expect(document.querySelector("main#main")).not.toBeNull(), {
        timeout: 4000,
      });
      expect(document.querySelector("main#main")!.textContent?.length ?? 0).toBeGreaterThan(30);
    });
  }
  it("redirects a student away from /admin and signed-out users to /login", async () => {
    actions.signInDemo("student");
    const r1 = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/admin"] }),
      context: { queryClient: new QueryClient() },
    });
    render(<RouterProvider router={r1} />);
    await waitFor(() => expect(r1.state.location.pathname).toBe("/student"));
    cleanup();
    actions.signOut();
    const r2 = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/hr"] }),
      context: { queryClient: new QueryClient() },
    });
    render(<RouterProvider router={r2} />);
    await waitFor(() => expect(r2.state.location.pathname).toBe("/login"));
  });
});
