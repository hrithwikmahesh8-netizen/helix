import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";

// Toggle before each test. The store and the pages read the same flag.
const h = vi.hoisted(() => ({
  apiMode: true,
  resumeText: "",
  lastAts: null as number | null,
  jobs: [] as any[],
}));

vi.mock("@/lib/data-mode", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data-mode")>();
  return {
    ...actual,
    isApiMode: () => h.apiMode,
    getDataMode: () => (h.apiMode ? "api" : "demo"),
  };
});

const studentUser = {
  id: 7,
  name: "Aarav Menon",
  email: "aarav@demo.edu",
  role: "student" as const,
};

vi.mock("@/lib/api-client", () => ({
  api: {
    auth: {
      me: vi.fn(async () => ({ user: studentUser })),
      logout: vi.fn(async () => undefined),
    },
  },
}));

const sampleText = `Aarav Menon
aarav.menon@example.com | +91 90000 10001 | Kochi, Kerala

Summary
Final-year B.Tech CSE student building full-stack web applications with React and Node.js.

Skills
JavaScript, TypeScript, React, Node.js, SQL, Git`;

vi.mock("@/lib/api-adapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-adapter")>();
  return {
    ...actual,
    loadApiState: vi.fn(async (user: { id: number; role: string }) => ({
      role: user.role,
      accountKey: `api:${user.id}`,
      profile: {
        ...(await import("@/lib/demo-data")).demoProfile,
        name: "Aarav Menon",
        resumeText: h.resumeText,
      },
      applications: [
        {
          id: "3",
          jobId: "7",
          appliedOn: "2026-12-15T05:30:00.000Z",
          status: "Rejected" as const,
          jobTitle: "Web Developer Intern",
          jobCompany: "Nova Systems",
        },
      ],
      jobs: h.jobs,
      candidates: [],
      notifications: [],
      drives: [],
      users: [],
      companies: [],
      announcements: [],
      audit: [],
      tests: [],
      attempts: [],
      savedJobIds: [],
      registeredDriveIds: [],
      lastAts: h.lastAts,
      resumeFileName: "aarav_menon.docx",
    })),
  };
});

import { routeTree } from "@/routeTree.gen";
import { Route as rootRoute } from "@/routes/__root";
import { actions, hydrateStore, refreshFromApi, resetDemo } from "@/lib/store";

// The root route renders <html>/<body> for SSR; jsdom cannot mount that inside a div.
(rootRoute.options as { shellComponent?: unknown }).shellComponent = ({
  children,
}: {
  children: React.ReactNode;
}) => <>{children}</>;

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("API mode UI", () => {
  beforeEach(() => {
    h.apiMode = true;
    h.resumeText = "";
    h.lastAts = null;
    h.jobs = [];
  });

  it("resume lab preloads the stored resume with the API copy", async () => {
    // Mount the lab before the stored resume text arrives, as on a real API load.
    renderAt("/student/resume");
    await waitFor(() => expect(document.body.textContent).toContain("Loading your workspace"), {
      timeout: 4000,
    });
    await act(async () => {
      await refreshFromApi();
    });
    await waitFor(
      () => expect(document.querySelector('textarea[aria-label="Resume text"]')).not.toBeNull(),
      { timeout: 4000 },
    );
    const box = document.querySelector('textarea[aria-label="Resume text"]') as HTMLTextAreaElement;
    expect(box.value).toBe("");

    h.resumeText = sampleText;
    await act(async () => {
      await refreshFromApi();
    });
    await waitFor(() => expect(box.value).toContain("Aarav Menon"), { timeout: 4000 });
    expect(box.value).toBe(sampleText);

    const uploadBox = document.querySelector("main button[type=button]")!;
    expect(uploadBox.textContent).toContain("aarav_menon.docx");
    expect(uploadBox.textContent).toContain("uploaded to your account on the server");
    expect(uploadBox.textContent).not.toContain("never uploaded");
    expect(document.body.textContent).toContain("An uploaded file is stored on the server");
  });

  it("shows only the server ATS score as the total in the resume lab", async () => {
    h.resumeText = sampleText;
    h.lastAts = 42;
    h.jobs = [{ id: "1", title: "Frontend Engineer", company: "Acme", status: "open", skills: [], niceToHave: [], eligibleYears: [] }];
    renderAt("/student/resume");
    await waitFor(() => expect(document.body.textContent).toContain("Loading your workspace"), {
      timeout: 4000,
    });
    await act(async () => {
      await refreshFromApi();
    });
    await waitFor(
      () => expect(document.querySelector('textarea[aria-label="Resume text"]')).not.toBeNull(),
      { timeout: 4000 },
    );
    const runBtn = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Run AI agents"),
    ) as HTMLButtonElement;
    await act(async () => {
      runBtn.click();
    });
    await waitFor(
      () => expect(document.querySelector('[aria-label="ATS total 42 of 100"]')).not.toBeNull(),
      { timeout: 4000 },
    );
  });

  it("closed-job application shows its real title and hides Withdraw", async () => {
    renderAt("/student/applications");
    await waitFor(() => expect(document.body.textContent).toContain("Loading your workspace"), {
      timeout: 4000,
    });
    await act(async () => {
      await refreshFromApi();
    });
    await waitFor(() => expect(document.body.textContent).toContain("Web Developer Intern"), {
      timeout: 4000,
    });
    expect(document.body.textContent).toContain("Vacancy closed");
    expect(document.body.textContent).toContain("Nova Systems");
    expect(document.body.textContent).toContain("Rejected");
    expect(document.body.textContent).not.toContain("Vacancy removed");
    const withdraw = [...document.querySelectorAll("button")].filter(
      (b) => b.textContent?.trim() === "Withdraw",
    );
    expect(withdraw).toHaveLength(0);
  });
});

describe("Demo mode UI", () => {
  beforeEach(() => {
    h.apiMode = false;
    resetDemo();
    hydrateStore();
    actions.signInDemo("student");
  });

  it("still shows Withdraw on active demo applications", async () => {
    renderAt("/student/applications");
    await waitFor(() => expect(document.body.textContent).toContain("Application history"), {
      timeout: 4000,
    });
    await waitFor(
      () => {
        const withdraw = [...document.querySelectorAll("button")].filter(
          (b) => b.textContent?.trim() === "Withdraw",
        );
        expect(withdraw.length).toBeGreaterThan(0);
      },
      { timeout: 4000 },
    );
    expect(document.body.textContent).not.toContain("Vacancy closed");
  });
});
