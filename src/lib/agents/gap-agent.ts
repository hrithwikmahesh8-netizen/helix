// Skill-gap analysis. For every missing skill it measures how much your
// average match would rise across all open jobs if you learned it.
import type { Job } from "../types";
import { categoryOf, type SkillCategory } from "./ontology";
import { matchJob, type MatchProfile } from "./matching-agent";

export interface GapItem {
  skill: string;
  category: SkillCategory | "Other";
  demand: number;
  jobs: string[];
  uplift: number;
  hint: string;
}

const HINTS: Record<string, string> = {
  Languages: "Solve 20 problems in it and build one small CLI or API project.",
  Frontend: "Rebuild one page of a product you like and publish it.",
  Backend: "Build a CRUD API with auth and write the endpoints in the README.",
  Databases: "Design a schema for a project you own and write 10 real queries against it.",
  "Data & AI":
    "Reproduce a Kaggle notebook end to end, then change one assumption and explain the result.",
  "Cloud & DevOps": "Containerise an existing project and deploy it on a free tier.",
  Mobile: "Ship a two-screen app that calls a public API.",
  Testing: "Add tests to an existing project and show the coverage badge.",
  Design: "Redesign one screen and document your decisions.",
  "CS Core": "Revise the fundamentals weekly and explain each topic aloud.",
  Other: "Build one small project that uses it and add it to your resume.",
};

export function skillGapReport(profile: MatchProfile, jobs: Job[], top = 6) {
  const open = jobs.filter((j) => j.status === "open");
  if (open.length === 0) return { gaps: [] as GapItem[], averageMatch: 0 };
  const base = open.map((j) => matchJob(profile, j));
  const averageMatch = Math.round(base.reduce((a, m) => a + m.score, 0) / open.length);
  const demand = new Map<string, string[]>();
  base.forEach((m, i) =>
    m.missing.forEach((s) => demand.set(s, [...(demand.get(s) ?? []), open[i]!.title])),
  );
  const gaps: GapItem[] = [...demand.entries()].map(([skill, titles]) => {
    const withSkill = { ...profile, skills: [...profile.skills, skill] };
    const after = open.reduce((a, j) => a + matchJob(withSkill, j).score, 0) / open.length;
    const category = categoryOf(skill);
    return {
      skill,
      category,
      demand: titles.length,
      jobs: titles,
      uplift: Math.round((after - averageMatch) * 10) / 10,
      hint: HINTS[category] ?? HINTS["Other"]!,
    };
  });
  gaps.sort((a, b) => b.uplift - a.uplift || b.demand - a.demand);
  return { gaps: gaps.slice(0, top), averageMatch };
}
