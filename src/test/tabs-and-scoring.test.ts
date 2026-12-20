import { beforeEach, describe, expect, it } from "vitest";
import { analyzeResume } from "@/lib/ats";
import { demoSampleResume } from "@/lib/demo-data";
import { buildResume } from "@/lib/resume-builder";
import { blankProfile } from "@/lib/demo-data";
import { actions, getState, hydrateStore, resetDemo } from "@/lib/store";

describe("ATS scoring resists gibberish", () => {
  it("scores random words near zero", () => {
    const junk =
      "asdf qwer zxcv lorem blah wibble wobble frobnicate quux plugh xyzzy foo bar baz ".repeat(20);
    expect(analyzeResume(junk, ["React", "SQL"]).total).toBeLessThan(10);
  });
  it("does not reward section words with no content", () => {
    const r = analyzeResume("Education\nExperience\nProjects\nSkills\nCertifications", ["React"]);
    expect(r.total).toBeLessThan(10);
    expect(r.categories.find((c) => c.key === "sections")!.score).toBe(0);
  });
  it("an untouched builder resume scores low", () => {
    const text = buildResume(blankProfile("Test Person", "t@x.test")).text;
    expect(analyzeResume(text, ["React"]).total).toBeLessThan(15);
  });
  it("still rewards a real resume", () => {
    const r = analyzeResume(demoSampleResume, ["React", "TypeScript", "SQL"]);
    expect(r.credibility).toBe(1);
    expect(r.total).toBeGreaterThan(65);
  });
});

describe("two browser tabs", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    hydrateStore();
    resetDemo();
  });

  it("keeps the signed-in role per tab, not shared", () => {
    actions.signInDemo("hr");
    const hrSession = sessionStorage.getItem("helix-session-v1")!;
    // "tab 2": a different session on the same shared localStorage
    sessionStorage.setItem(
      "helix-session-v1",
      JSON.stringify({ role: "student", accountKey: "demo:student", demo: true }),
    );
    hydrateStore();
    expect(getState().role).toBe("student");
    // back to tab 1 after a refresh
    sessionStorage.setItem("helix-session-v1", hrSession);
    hydrateStore();
    expect(getState().role).toBe("hr");
  });

  it("syncs shared data from another tab without touching this tab's login", () => {
    actions.signInDemo("student");
    const before = JSON.parse(localStorage.getItem("helix-state-v4")!);
    before.announcements = [
      {
        id: "x1",
        title: "From the other tab",
        body: "hello",
        from: "Placement Cell",
        at: new Date().toISOString(),
      },
      ...before.announcements,
    ];
    window.dispatchEvent(
      new StorageEvent("storage", { key: "helix-state-v4", newValue: JSON.stringify(before) }),
    );
    expect(getState().announcements[0]?.title).toBe("From the other tab");
    expect(getState().role).toBe("student");
    expect(getState().profile.name).toBe("Aarav Mehta");
  });

  it("an application made in one tab is visible to HR in another", () => {
    actions.signInDemo("student");
    actions.apply("j1", "", "Frontend Engineer I");
    const saved = localStorage.getItem("helix-state-v4")!;
    // HR tab loads fresh from shared storage with its own session
    sessionStorage.setItem(
      "helix-session-v1",
      JSON.stringify({ role: "hr", accountKey: "demo:hr", demo: true }),
    );
    hydrateStore();
    expect(getState().role).toBe("hr");
    expect(
      getState().candidates.some((c) => c.studentKey === "demo:student" && c.jobId === "j1"),
    ).toBe(true);
    expect(saved).toContain("demo:student");
  });
});
