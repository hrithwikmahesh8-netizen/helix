import { describe, expect, it } from "vitest";
import { demoJobs, demoProfile, demoSampleResume, demoCandidates } from "@/lib/demo-data";
import { parseResume } from "@/lib/agents/parsing-agent";
import { extractSkills } from "@/lib/agents/skill-agent";
import { runAtsAgent } from "@/lib/agents/ats-agent";
import { matchJob, rankJobsForStudent } from "@/lib/agents/matching-agent";
import { rankApplicants } from "@/lib/agents/ranking-agent";
import { skillGapReport } from "@/lib/agents/gap-agent";
import { runPipeline } from "@/lib/agents/orchestrator";
import { scanSkills } from "@/lib/agents/ontology";

describe("Resume Parsing Agent", () => {
  const p = parseResume(demoSampleResume);
  it("finds contact details and header", () => {
    expect(p.name).toBe("Aarav Mehta");
    expect(p.headline).toBe("Full-stack Developer");
    expect(p.email).toBe("aarav.mehta@demo.edu");
  });
  it("segments sections and entities", () => {
    expect(p.sections.map((s) => s.key)).toEqual([
      "education",
      "experience",
      "projects",
      "skills",
      "achievements",
    ]);
    expect(p.education[0]?.degree).toMatch(/B\.Tech/);
    expect(p.education[0]?.score).toMatch(/8\.6/);
    expect(p.experience[0]?.org).toBe("Brightline Apps");
    expect(p.experience[0]?.bullets.length).toBe(3);
    expect(p.projects.map((x) => x.name)).toEqual(["CampusCart", "StudyBuddy"]);
    expect(p.skillsLine).toContain("React");
  });
});

describe("Skill Extraction Agent", () => {
  const parsed = parseResume(demoSampleResume);
  const r = extractSkills(demoSampleResume, parsed);
  it("extracts aliases and flags evidence", () => {
    const names = r.skills.map((s) => s.name);
    expect(names).toEqual(
      expect.arrayContaining(["React", "TypeScript", "Node.js", "MySQL", "SQL", "Python"]),
    );
    expect(r.skills.find((s) => s.name === "React")!.evidence).toContain("experience");
  });
  it("infers implied skills", () => {
    const x = extractSkills(
      "Skills: Next.js, Express, Spring Boot",
      parseResume("Skills: Next.js, Express, Spring Boot"),
    );
    expect(x.skills.find((s) => s.name === "JavaScript")?.implied).toBe(true);
    expect(x.skills.find((s) => s.name === "Java")?.implied).toBe(true);
  });
  it("is boundary safe", () => {
    const n = scanSkills(
      "I know JavaScript and react-native but not Java. We excel in teamwork. Go to market.",
    ).map((h) => h.name);
    expect(n).toContain("JavaScript");
    expect(n).toContain("React Native");
    expect(n).toContain("Java");
    expect(n).not.toContain("React");
    expect(n).not.toContain("Excel");
    expect(n).not.toContain("Go");
    expect(scanSkills("C++, C#, Node.js and .NET").map((h) => h.name)).toEqual(
      expect.arrayContaining(["C++", "C#", "Node.js", ".NET"]),
    );
  });
});

describe("ATS Analysis Agent", () => {
  it("scores and explains", () => {
    const parsed = parseResume(demoSampleResume);
    const r = runAtsAgent(demoSampleResume, parsed, ["React", "TypeScript", "Docker"]);
    expect(r.total).toBeGreaterThan(50);
    expect(r.categories.reduce((a, c) => a + c.weight, 0)).toBeCloseTo(1, 5);
    expect(r.missingKeywords).toEqual(["Docker"]);
    expect(r.tips.some((t) => t.id === "keywords")).toBe(true);
    expect(r.checks.find((c) => c.key === "email")?.ok).toBe(true);
  });
});

describe("Job Matching Agent", () => {
  it("scores in range with reasons, and gives related-skill partial credit", () => {
    const j = demoJobs.find((x) => x.id === "j4")!; // needs PostgreSQL; student has SQL
    const m = matchJob(demoProfile, j);
    expect(m.score).toBeGreaterThan(0);
    expect(m.score).toBeLessThanOrEqual(100);
    expect(m.related.some((r) => r.need === "PostgreSQL" && r.have === "SQL")).toBe(true);
    expect(m.reasons.length).toBeGreaterThan(2);
  });
  it("ranks the best-fit job first", () => {
    const r = rankJobsForStudent(demoProfile, demoJobs);
    expect(["j1", "j4", "j7"]).toContain(r[0]!.job.id);
    expect(r[0]!.match.score).toBeGreaterThanOrEqual(r[r.length - 1]!.match.score);
  });
});

describe("Candidate Ranking Agent", () => {
  it("orders applicants by composite score with ranks", () => {
    const r = rankApplicants(demoJobs[0]!, demoCandidates);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3, 4]);
    expect(r[0]!.candidate.name).toBe("Ishita Rao");
    expect(r.at(-1)!.candidate.name).toBe("Rohan Das");
    expect(r[0]!.composite).toBeGreaterThan(r.at(-1)!.composite);
  });
});

describe("Gap analysis + pipeline", () => {
  it("quantifies uplift", () => {
    const g = skillGapReport(demoProfile, demoJobs);
    expect(g.gaps.length).toBeGreaterThan(0);
    expect(g.gaps[0]!.uplift).toBeGreaterThan(0);
  });
  it("runs all agents", () => {
    const r = runPipeline({
      text: demoSampleResume,
      profile: demoProfile,
      jobs: demoJobs,
      target: demoJobs[0]!,
    });
    expect(r.runs.map((x) => x.id)).toEqual(["parsing", "skills", "ats", "matching", "gaps"]);
    expect(r.ranked.length).toBe(demoJobs.length);
  });
});
