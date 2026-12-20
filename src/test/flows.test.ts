import { beforeEach, describe, expect, it } from "vitest";
import { actions, getState, hydrateStore, rankCandidates, resetDemo } from "@/lib/store";
import { makeAccount, verifyPassword } from "@/lib/auth";
import { scoreAttempt } from "@/lib/aptitude";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetDemo();
  actions.signOut();
  hydrateStore();
});

describe("cross-role flow", () => {
  it("student applies → HR ranks, shortlists and schedules → student sees live status", () => {
    actions.signInDemo("student");
    actions.apply("j1", "Excited!", "Frontend Engineer I");
    expect(getState().applications[0]?.jobId).toBe("j1");

    actions.signInDemo("hr");
    const job = getState().jobs.find((j) => j.id === "j1")!;
    const ranked = rankCandidates(job, getState().candidates);
    const mine = ranked.find((r) => r.candidate.studentKey === "demo:student")!;
    expect(mine).toBeTruthy();
    actions.setCandidateStatus(mine.candidate.id, "Shortlisted");
    actions.scheduleInterview(
      mine.candidate.id,
      new Date(Date.now() + 864e5).toISOString().slice(0, 16),
      "online",
      "meet",
    );
    expect(getState().candidates.find((c) => c.id === mine.candidate.id)?.status).toBe("Interview");

    actions.signInDemo("student");
    const n = getState().notifications.filter((x) => x.to === "demo:student");
    expect(n.some((x) => x.title === "Interview scheduled")).toBe(true);
  });

  it("blocks illegal status jumps and duplicate applications", () => {
    actions.signInDemo("student");
    actions.apply("j2", "", "x");
    actions.apply("j2", "", "x");
    expect(getState().applications.filter((a) => a.jobId === "j2").length).toBe(1);
    const c = getState().candidates.find(
      (x) => x.jobId === "j2" && x.studentKey === "demo:student",
    )!;
    actions.setCandidateStatus(c.id, "Offer"); // Applied → Offer is not allowed
    expect(getState().candidates.find((x) => x.id === c.id)?.status).toBe("Applied");
  });
});

describe("accounts and approval", () => {
  it("registers HR as pending, blocks posting until admin approves", async () => {
    const acct = await makeAccount("Rita HR", "rita@acme.test", "hr", "supersecret1");
    expect(await verifyPassword(acct, "supersecret1")).toBe(true);
    expect(await verifyPassword(acct, "wrong-password")).toBe(false);
    expect(
      actions.registerAccount(acct, {
        company: {
          name: "Acme Robotics",
          industry: "Hardware",
          website: "",
          about: "",
          status: "Pending",
        },
      }),
    ).toBe(true);
    expect(actions.registerAccount(acct)).toBe(false); // duplicate email
    const post = {
      title: "QA Engineer",
      location: "Pune",
      remote: false,
      type: "Full-time" as const,
      salary: "₹6 LPA",
      skills: ["Selenium"],
      niceToHave: [],
      description: "Test things well and often.",
      openings: 1,
      minCgpa: null,
      eligibleYears: [],
      deadline: "",
    };
    actions.postJob(post);
    expect(getState().jobs.some((j) => j.title === "QA Engineer")).toBe(false);
    actions.signInDemo("admin");
    const req = getState().companies.find((c) => c.name === "Acme Robotics")!;
    actions.setCompanyStatus(req.id, "Approved");
    actions.signInAccount(acct);
    actions.postJob(post);
    expect(
      getState().jobs.some((j) => j.title === "QA Engineer" && j.company === "Acme Robotics"),
    ).toBe(true);
  });

  it("keeps each student's data separate and starts new accounts blank", async () => {
    const a = await makeAccount("New Student", "new@stu.test", "student", "password123");
    actions.registerAccount(a);
    expect(getState().profile.name).toBe("New Student");
    expect(getState().applications.length).toBe(0);
    actions.updateProfile({ skills: ["Python"] });
    actions.signInDemo("student");
    expect(getState().profile.name).toBe("Aarav Mehta");
    actions.signInAccount(a);
    expect(getState().profile.skills).toEqual(["Python"]);
  });

  it("never removes the last admin", () => {
    actions.signInDemo("admin");
    const admins = getState().users.filter((u) => u.role === "admin");
    actions.toggleUser(admins[0]!.id);
    expect(getState().users.find((u) => u.id === admins[0]!.id)?.active).toBe(true);
  });
});

describe("aptitude", () => {
  it("scores attempts and allows one attempt per student", () => {
    actions.signInDemo("student");
    const t = getState().tests[0]!;
    const answers = Object.fromEntries(t.questions.map((q) => [q.id, q.answer]));
    const r = scoreAttempt(t.questions, answers);
    expect(r.percent).toBe(100);
    actions.submitAttempt({
      testId: t.id,
      answers,
      secondsUsed: 100,
    });
    actions.submitAttempt({ testId: t.id, answers: {}, secondsUsed: 1 });
    expect(
      getState().attempts.filter((a) => a.studentKey === "demo:student" && a.testId === t.id)
        .length,
    ).toBe(1);
  });
});
