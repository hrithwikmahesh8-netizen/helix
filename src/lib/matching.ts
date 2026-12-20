// Transparent, deterministic skill matching. This is a rule-based baseline,
// NOT an NLP model. Replace with an embedding/NLP service via the API later;
// keep the same return shape so the UI does not change.

import type { EligibilityItem, Job, StudentProfile } from "./types";

export interface MatchResult {
  score: number; // 0-100
  matched: string[];
  missing: string[];
  bonus: string[];
}

const norm = (s: string) => s.trim().toLowerCase();

export function computeMatch(
  studentSkills: string[],
  required: string[],
  niceToHave: string[] = [],
): MatchResult {
  const have = new Set(studentSkills.map(norm));
  const matched = required.filter((s) => have.has(norm(s)));
  const missing = required.filter((s) => !have.has(norm(s)));
  const bonus = niceToHave.filter((s) => have.has(norm(s)));
  if (required.length === 0) return { score: 0, matched, missing, bonus };
  // Required skills weigh 85%, nice-to-have 15%.
  const req = matched.length / required.length;
  const nice = niceToHave.length ? bonus.length / niceToHave.length : 0;
  const score = Math.round(req * 85 + nice * 15);
  return { score: Math.min(100, score), matched, missing, bonus };
}

const STOP = new Set(
  "a an the and or of to in on for with at by from as is are was were be been being this that these those it its we you your our their they he she i my me us not no but if then than so such can will would should could may might must do does did done have has had having using use used able via per over under into out up down about also more most other any all each both own same very just only new including include includes experience knowledge strong good work working team role job candidate looking required requirements preferred skills ability years year".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/c\+\+/g, " cpp ")
    .replace(/node\.js/g, " nodejs ")
    .replace(/react\.js/g, " react ")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

function termFreq(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const n = tokens.length || 1;
  for (const [k, v] of tf) tf.set(k, v / n);
  return tf;
}

function buildIdf(docs: string[][]) {
  const N = docs.length;
  const df = new Map<string, number>();
  for (const tokens of docs) for (const t of new Set(tokens)) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = new Map<string, number>();
  for (const [t, d] of df) idf.set(t, Math.log((N + 1) / (d + 1)) + 1);
  return { idf, defaultIdf: Math.log(N + 1) + 1 };
}

function vectorise(tokens: string[], idf: ReturnType<typeof buildIdf>): Map<string, number> {
  const tf = termFreq(tokens);
  const v = new Map<string, number>();
  for (const [t, f] of tf) v.set(t, f * (idf.idf.get(t) ?? idf.defaultIdf));
  return v;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (const x of a.values()) na += x * x;
  for (const y of b.values()) nb += y * y;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, x] of small) {
    const y = large.get(t);
    if (y !== undefined) dot += x * y;
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

/** TF-IDF cosine between two texts. Typical values are low; 0.35 saturates to 100%. */
export function tfidfCosine(textA: string, textB: string): number {
  const ta = tokenize(textA);
  const tb = tokenize(textB);
  const idf = buildIdf([ta, tb]);
  return cosine(vectorise(ta, idf), vectorise(tb, idf));
}

export function eligibilityFor(
  profile: StudentProfile,
  job: Job,
  today = new Date().toISOString().slice(0, 10),
): EligibilityItem[] {
  const items: EligibilityItem[] = [];
  if (job.minCgpa != null) {
    items.push({
      key: "cgpa",
      label: "Minimum CGPA",
      required: String(job.minCgpa),
      actual: String(profile.cgpa),
      ok: profile.cgpa >= job.minCgpa,
    });
  }
  if (job.eligibleYears.length) {
    items.push({
      key: "year",
      label: "Graduation year",
      required: job.eligibleYears.join(", "),
      actual: String(profile.gradYear),
      ok: job.eligibleYears.includes(profile.gradYear),
    });
  }
  const deadlinePassed = !!job.deadline && job.deadline < today;
  items.push({
    key: "deadline",
    label: "Application window",
    required: job.deadline ? `by ${job.deadline}` : "open",
    actual: job.status !== "open" ? "closed" : deadlinePassed ? "deadline passed" : "open",
    ok: job.status === "open" && !deadlinePassed,
  });
  return items;
}

export function isEligible(profile: StudentProfile, job: Job): boolean {
  return eligibilityFor(profile, job).every((e) => e.ok);
}

export function similarityScore(profile: StudentProfile, job: Job): number {
  const studentDoc = [profile.headline, profile.skills.join(" "), profile.resumeText]
    .filter(Boolean)
    .join("\n");
  const jobDoc = `${job.title}\n${job.description}\n${job.skills.join(" ")}`;
  const cos = tfidfCosine(studentDoc, jobDoc);
  return Math.round(Math.min(1, cos / 0.35) * 100);
}
