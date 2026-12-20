// Agent 5 — Candidate Ranking. Ranks a job's applicants for HR with a published,
// weighted formula and a per-candidate explanation.
import type { Candidate, Job } from "../types";
import { scoreSkills, semanticScore } from "./matching-agent";

export const RANK_WEIGHTS = { skills: 0.45, semantic: 0.2, ats: 0.25, cgpa: 0.1 } as const;

export interface RankedApplicant {
  candidate: Candidate;
  rank: number;
  composite: number;
  parts: { skills: number; semantic: number; ats: number; cgpa: number };
  matched: string[];
  missing: string[];
  flags: string[];
  reasons: string[];
}

export function rankApplicants(job: Job, candidates: Candidate[]): RankedApplicant[] {
  const rows = candidates
    .filter((c) => c.jobId === job.id)
    .map((c) => {
      const sk = scoreSkills(c.skills, job);
      const sem = semanticScore(c.skills.join(" "), job);
      const parts = {
        skills: sk.score,
        semantic: sem,
        ats: c.atsScore,
        cgpa: Math.round(Math.min(10, c.cgpa) * 10),
      };
      const composite = Math.round(
        parts.skills * RANK_WEIGHTS.skills +
          parts.semantic * RANK_WEIGHTS.semantic +
          parts.ats * RANK_WEIGHTS.ats +
          parts.cgpa * RANK_WEIGHTS.cgpa,
      );
      const flags: string[] = [];
      if (job.minCgpa != null && c.cgpa < job.minCgpa)
        flags.push(`CGPA ${c.cgpa} below cut-off ${job.minCgpa}`);
      if (sk.missing.length >= Math.ceil(job.skills.length / 2))
        flags.push("Missing half or more of required skills");
      if (c.atsScore < 60) flags.push("Low ATS score — resume may be hard to parse");
      const reasons = [
        `Skills ${parts.skills}/100 × ${RANK_WEIGHTS.skills * 100}% — ${sk.matched.length}/${job.skills.length} required covered.`,
        `Semantic fit ${parts.semantic}/100 × ${RANK_WEIGHTS.semantic * 100}%.`,
        `ATS ${parts.ats}/100 × ${RANK_WEIGHTS.ats * 100}%.`,
        `CGPA ${c.cgpa} → ${parts.cgpa}/100 × ${RANK_WEIGHTS.cgpa * 100}%.`,
      ];
      return {
        candidate: c,
        rank: 0,
        composite,
        parts,
        matched: sk.matched,
        missing: sk.missing,
        flags,
        reasons,
      };
    })
    .sort((a, b) => b.composite - a.composite || b.candidate.atsScore - a.candidate.atsScore);
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return rows;
}
