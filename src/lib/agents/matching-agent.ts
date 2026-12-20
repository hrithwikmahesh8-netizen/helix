// Agent 4 — Job Matching. Blends a transparent skill score (required, related,
// nice-to-have) with an ontology-expanded TF-IDF cosine similarity of the
// resume against the job description. Returns the reasons behind every number.
//
// NOTE: this is classical NLP (TF-IDF + cosine + a skill ontology). It is NOT a
// neural sentence-transformer. `EmbeddingProvider` marks the swap point.
import { eligibilityFor, tfidfCosine, tokenize } from "../matching";
import type { EligibilityItem, Job, StudentProfile } from "../types";
import { impliedBy, relatedOf, scanSkills } from "./ontology";

export const MATCH_WEIGHTS = { skills: 0.75, semantic: 0.25 } as const;

export type MatchProfile = Pick<
  StudentProfile,
  "skills" | "headline" | "resumeText" | "projects" | "experience"
>;

export interface JobMatch {
  score: number;
  skillScore: number;
  semanticScore: number;
  matched: string[];
  bonus: string[];
  related: { need: string; have: string }[];
  missing: string[];
  sharedTerms: string[];
  eligibility: EligibilityItem[];
  eligible: boolean;
  reasons: string[];
}

const norm = (s: string) => s.trim().toLowerCase();

/** Pluggable embedding backend. Today: ontology-expanded TF-IDF. Later: MiniLM / S-BERT served by the API. */
export interface EmbeddingProvider {
  similarity(a: string, b: string): number;
}
export const tfidfProvider: EmbeddingProvider = {
  similarity: (a, b) => tfidfCosine(expand(a), expand(b)),
};
let provider: EmbeddingProvider = tfidfProvider;
export const setEmbeddingProvider = (p: EmbeddingProvider) => {
  provider = p;
};

/** Append canonical skill + category tokens so "Postgres" and "MySQL" share a concept. */
export function expand(text: string): string {
  const hits = scanSkills(text);
  const extra = hits
    .flatMap((h) => [h.name, ...impliedBy(h.name)])
    .flatMap((n) => [`skill${n.replace(/[^a-z0-9]/gi, "").toLowerCase()}`]);
  const cats = hits.map((h) => `cat${h.category.replace(/[^a-z]/gi, "").toLowerCase()}`);
  return `${text}\n${extra.join(" ")} ${cats.join(" ")}`;
}

export function profileDocument(p: MatchProfile): string {
  return [
    p.headline,
    p.skills.join(" "),
    ...p.projects.map((x) => `${x.title} ${x.description}`),
    ...p.experience.map((x) => `${x.role} ${x.company} ${x.description}`),
    p.resumeText,
  ]
    .filter(Boolean)
    .join("\n");
}

export const jobDocument = (j: Job) =>
  `${j.title}\n${j.description}\n${j.skills.join(" ")} ${j.niceToHave.join(" ")}`;

export interface SkillScore {
  score: number;
  matched: string[];
  bonus: string[];
  related: { need: string; have: string }[];
  missing: string[];
}

export function scoreSkills(
  studentSkills: string[],
  job: Pick<Job, "skills" | "niceToHave">,
): SkillScore {
  const have = new Set(studentSkills.map(norm));
  for (const s of studentSkills) for (const i of impliedBy(s)) have.add(norm(i));
  const matched = job.skills.filter((s) => have.has(norm(s)));
  const rest = job.skills.filter((s) => !have.has(norm(s)));
  const related: SkillScore["related"] = [];
  const missing: string[] = [];
  for (const need of rest) {
    const alt = relatedOf(need).find((r) => have.has(norm(r)));
    if (alt) related.push({ need, have: studentSkills.find((s) => norm(s) === norm(alt)) ?? alt });
    else missing.push(need);
  }
  const bonus = job.niceToHave.filter((s) => have.has(norm(s)));
  if (job.skills.length === 0) return { score: 0, matched, bonus, related, missing };
  const req = (matched.length + 0.5 * related.length) / job.skills.length;
  const nice = job.niceToHave.length ? bonus.length / job.niceToHave.length : 0;
  return {
    score: Math.min(100, Math.round(req * 85 + nice * 15)),
    matched,
    bonus,
    related,
    missing,
  };
}

export function semanticScore(doc: string, job: Job): number {
  const cos = provider.similarity(doc, jobDocument(job));
  return Math.round(Math.min(1, cos / 0.3) * 100);
}

function sharedTerms(doc: string, job: Job): string[] {
  const jt = new Map<string, number>();
  for (const t of tokenize(jobDocument(job))) jt.set(t, (jt.get(t) ?? 0) + 1);
  const dt = new Set(tokenize(doc));
  return [...jt.entries()]
    .filter(([t]) => dt.has(t) && t.length > 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);
}

export function matchJob(
  p: MatchProfile & Partial<Pick<StudentProfile, "cgpa" | "gradYear">>,
  job: Job,
  today?: string,
): JobMatch {
  const sk = scoreSkills(p.skills, job);
  const doc = profileDocument(p);
  const sem = semanticScore(doc, job);
  const score = Math.round(sk.score * MATCH_WEIGHTS.skills + sem * MATCH_WEIGHTS.semantic);
  const eligibility =
    p.cgpa != null && p.gradYear != null ? eligibilityFor(p as StudentProfile, job, today) : [];
  const eligible = eligibility.every((e) => e.ok);

  const reasons: string[] = [];
  reasons.push(
    `Covers ${sk.matched.length} of ${job.skills.length} required skills${sk.matched.length ? ` (${sk.matched.join(", ")})` : ""}.`,
  );
  for (const r of sk.related)
    reasons.push(`${r.have} is related to ${r.need} — counted as half credit.`);
  if (sk.missing.length) reasons.push(`Missing required: ${sk.missing.join(", ")}.`);
  if (sk.bonus.length) reasons.push(`Bonus for nice-to-have: ${sk.bonus.join(", ")}.`);
  reasons.push(
    `Profile text vs job description similarity: ${sem}/100 (ontology-expanded TF-IDF cosine).`,
  );
  for (const e of eligibility)
    if (!e.ok)
      reasons.push(`Not eligible — ${e.label}: needs ${e.required}, you have ${e.actual}.`);

  return {
    score,
    skillScore: sk.score,
    semanticScore: sem,
    matched: sk.matched,
    bonus: sk.bonus,
    related: sk.related,
    missing: sk.missing,
    sharedTerms: sharedTerms(doc, job),
    eligibility,
    eligible,
    reasons,
  };
}

export function rankJobsForStudent(
  p: MatchProfile & Partial<Pick<StudentProfile, "cgpa" | "gradYear">>,
  jobs: Job[],
) {
  return jobs
    .map((job) => ({ job, match: matchJob(p, job) }))
    .sort((a, b) => b.match.score - a.match.score);
}
