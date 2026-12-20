import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ apiMode: true }));

vi.mock("@/lib/data-mode", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data-mode")>();
  return {
    ...actual,
    isApiMode: () => h.apiMode,
    getDataMode: () => (h.apiMode ? "api" : "demo"),
  };
});

vi.mock("@/lib/api-client", () => ({
  api: {
    auth: {
      login: vi.fn(),
      me: vi.fn(),
      logout: vi.fn(async () => undefined),
    },
  },
}));

vi.mock("@/lib/api-adapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-adapter")>();
  return {
    ...actual,
    loadApiState: vi.fn(async (user: { id: number; name: string; role: string }) => ({
      role: user.role,
      accountKey: `api:${user.id}`,
      profile: { name: user.name, skills: [] },
      applications: [],
      jobs: [],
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
      lastAts: null,
      resumeFileName: null,
    })),
  };
});

import { routeTree } from "@/routeTree.gen";
import { Route as rootRoute } from "@/routes/__root";
import { actions, hydrateStore, resetDemo } from "@/lib/store";
import { makeAccount } from "@/lib/auth";
import { api } from "@/lib/api-client";

// The root route renders <html>/<body> for SSR; jsdom cannot mount that inside a div.
(rootRoute.options as { shellComponent?: unknown }).shellComponent = ({ children }: { children: React.ReactNode }) => (
  <>{children}</>
);

async function renderLogin() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/login"] }),
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(screen.getByLabelText("Email")).not.toBeNull());
  return router;
}

function fill(label: string, value: string) {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Login form (API mode)", () => {
  beforeEach(() => {
    h.apiMode = true;
  });

  it("shows an error for an invalid email", async () => {
    await renderLogin();
    fill("Email", "not-an-email");
    fill("Password", "password123");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address."));
  });

  it("shows an error for a short password", async () => {
    await renderLogin();
    fill("Email", "aarav@demo.edu");
    fill("Password", "short");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Password must be at least 8 characters."));
  });

  it("shows the API error for wrong credentials", async () => {
    vi.mocked(api.auth.login).mockRejectedValueOnce(new Error("Invalid email or password"));
    const router = await renderLogin();
    fill("Email", "aarav@demo.edu");
    fill("Password", "wrong-password");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/invalid email or password/i));
    expect(router.state.location.pathname).toBe("/login");
  });

  it("signs in successfully and navigates to the student dashboard", async () => {
    const user = { id: 7, name: "Aarav Menon", email: "aarav@demo.edu", role: "student" as const };
    vi.mocked(api.auth.login).mockResolvedValueOnce(undefined as never);
    vi.mocked(api.auth.me).mockResolvedValueOnce({ user, unreadNotifications: 0, sessionExpiresAt: null } as never);
    const router = await renderLogin();
    fill("Email", "aarav@demo.edu");
    fill("Password", "Demo@12345");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/student"), { timeout: 5000 });
  });
});

describe("Login form (demo mode)", () => {
  beforeEach(() => {
    h.apiMode = false;
    resetDemo();
    hydrateStore();
  });

  async function registerAndSignOut() {
    const acct = await makeAccount("New Student", "new@stu.test", "student", "password123");
    actions.registerAccount(acct);
    actions.signOut();
  }

  it("shows an error for wrong credentials", async () => {
    await registerAndSignOut();
    const router = await renderLogin();
    fill("Email", "new@stu.test");
    fill("Password", "wrong-password");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/email or password is incorrect/i));
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows an error for an unknown account", async () => {
    const router = await renderLogin();
    fill("Email", "nobody@demo.edu");
    fill("Password", "password123");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/email or password is incorrect/i));
    expect(router.state.location.pathname).toBe("/login");
  });

  it("signs in successfully and navigates to the student dashboard", async () => {
    await registerAndSignOut();
    const router = await renderLogin();
    fill("Email", "new@stu.test");
    fill("Password", "password123");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/student"), { timeout: 5000 });
  });
});
