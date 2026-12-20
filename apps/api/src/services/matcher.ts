// Job matching engine.
//  - NLP / similarity: TF-IDF vectors + cosine similarity between the student's text and the job text (implemented here, no library).
//  - Rule-based: skill overlap from the curated dictionary, qualification scoring, hard eligibility checks.
// Hard eligibility (CGPA, degree, graduation year, deadline) is reported SEPARATELY from the 0-100 match score.
import { canonicalList, extractSkills } from "./skills.js";

export const MATCH_WEIGHTS = { skills: 60, similarity: 25, qualifications: 15 };
export const SIM_SATURATION = 0.35; // cosine at/above this counts as a 100% text-similarity score (typical TF-IDF cosines are low)

const STOP = new Set(
  "a an the and or of to in on for with at by from as is are was were be been being this that these those it its we you your our their they he she i my me us not no but if then than so such can will would should could may might must do does did done have has had having using use used able via per etc over under into out up down about across within also more most other any all each both own same very just only new etc including include includes experience experienced knowledge strong good work working team teams role job candidate candidates looking required requirements preferred skills ability years year".split(
    " ",
  ),
);

export function tokenize(text: any): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/c\+\+/g, " cpp ")
    .replace(/c#/g, " csharp ")
    .replace(/node\.js/g, " nodejs ")
    .replace(/\.net/g, " dotnet ")
    .replace(/react\.js/g, " react ")
    .replace(/vue\.js/g, " vue ")
    .replace(/express\.js/g, " express ")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

function termFreq(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  const n = tokens.length || 1;
  for (const [k, v] of tf) tf.set(k, v / n);
  return tf;
}

export function buildIdf(docTokenArrays: string[][]) {
  const N = docTokenArrays.length;
  const df = new Map();
  for (const tokens of docTokenArrays)
    for (const t of new Set(tokens)) df.set(t, (df.get(t) || 0) + 1);
  const idf = new Map();
  for (const [t, d] of df) idf.set(t, Math.log((N + 1) / (d + 1)) + 1); // smoothed IDF
  return { idf, N, defaultIdf: Math.log(N + 1) + 1 };
}

function vectorise(tokens, idfObj) {
  const tf = termFreq(tokens);
  const v = new Map();
  for (const [t, f] of tf) v.set(t, f * (idfObj.idf.get(t) ?? idfObj.defaultIdf));
  return v;
}

export function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (const [, x] of a) na += x * x;
  for (const [, y] of b) nb += y * y;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, x] of small) if (large.has(t)) dot += x * (large.get(t) ?? 0);
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

// Cosine similarity of two texts, IDF computed over [a, b, ...corpus].
export function tfidfCosine(textA: any, textB: any, corpusTexts: string[] = []): number {
  const ta = tokenize(textA),
    tb = tokenize(textB);
  const idf = buildIdf([ta, tb, ...corpusTexts.map(tokenize)]);
  return cosine(vectorise(ta, idf), vectorise(tb, idf));
}

export const normDegree = (d) =>
  String(d || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

export function jobSkillsFromText(title: any, description: any): string[] {
  return extractSkills(`${title}\n${description}`, "").map((s) => s.name);
}

// student: {cgpa, degree, graduationYear, skills:[names], text, headline}
// job: {title, description, requiredSkills:[], minCgpa, eligibleDegrees:[], eligibleYears:[], deadline, status}
export function computeMatch({
  student,
  job,
  corpusTexts = [],
  today = new Date().toISOString().slice(0, 10),
}: any) {
  const required = canonicalList(job.requiredSkills || []);
  const have = new Set(canonicalList(student.skills || []).map((s) => s.toLowerCase()));
  const matchedSkills = required.filter((s) => have.has(s.toLowerCase()));
  const missingSkills = required.filter((s) => !have.has(s.toLowerCase()));
  const skillScore = required.length ? (matchedSkills.length / required.length) * 100 : null;

  // --- text similarity (TF-IDF + cosine) ---
  const studentDoc = [student.headline, (student.skills || []).join(" "), student.text]
    .filter(Boolean)
    .join("\n");
  const jobDoc = `${job.title} ${job.title}\n${job.description}\n${required.join(" ")}`;
  const cos = tfidfCosine(studentDoc, jobDoc, corpusTexts);
  const simScore = Math.min(1, cos / SIM_SATURATION) * 100;

  // --- hard eligibility (kept separate from score) ---
  const eligibility: any[] = [];
  const minCgpa = job.minCgpa ?? null;
  if (minCgpa !== null) {
    const okC =
      student.cgpa !== null &&
      student.cgpa !== undefined &&
      Number(student.cgpa) >= Number(minCgpa);
    eligibility.push({
      key: "cgpa",
      label: "Minimum CGPA",
      required: minCgpa,
      actual: student.cgpa ?? "not provided",
      ok: okC,
    });
  }
  const degs = (job.eligibleDegrees || []).filter(Boolean);
  if (degs.length) {
    const sd = normDegree(student.degree);
    const okD =
      !!sd &&
      degs.some((d) => {
        const nd = normDegree(d);
        return nd === "any" || nd === sd || sd.includes(nd) || nd.includes(sd);
      });
    eligibility.push({
      key: "degree",
      label: "Eligible degrees",
      required: degs.join(", "),
      actual: student.degree || "not provided",
      ok: okD,
    });
  }
  const yrs = (job.eligibleYears || []).map(Number).filter(Boolean);
  if (yrs.length) {
    const okY = !!student.graduationYear && yrs.includes(Number(student.graduationYear));
    eligibility.push({
      key: "year",
      label: "Graduation year",
      required: yrs.join(", "),
      actual: student.graduationYear || "not provided",
      ok: okY,
    });
  }
  const deadlinePassed = !!job.deadline && String(job.deadline).slice(0, 10) < today;
  const isOpen = job.status ? job.status === "open" : true;
  eligibility.push({
    key: "deadline",
    label: "Application window",
    required: `by ${String(job.deadline || "").slice(0, 10)}`,
    actual: !isOpen ? "closed" : deadlinePassed ? "deadline passed" : "open",
    ok: isOpen && !deadlinePassed,
  });
  const eligible = eligibility.every((e) => e.ok);

  // --- qualification fit (soft score, separate from hard rules) ---
  const qParts: number[] = [];
  if (minCgpa !== null && student.cgpa != null)
    qParts.push(Math.min(1, Number(student.cgpa) / Number(minCgpa)));
  else if (minCgpa !== null) qParts.push(0);
  if (degs.length) qParts.push(eligibility.find((e) => e.key === "degree")!.ok ? 1 : 0);
  if (yrs.length) qParts.push(eligibility.find((e) => e.key === "year")!.ok ? 1 : 0);
  const qualScore = qParts.length ? (qParts.reduce((a, b) => a + b, 0) / qParts.length) * 100 : 100;

  // --- final weighted score ---
  let w: any = { ...MATCH_WEIGHTS };
  if (skillScore === null) w = { skills: 0, similarity: 70, qualifications: 30 };
  const total =
    ((skillScore ?? 0) * w.skills + simScore * w.similarity + qualScore * w.qualifications) / 100;
  const score = Math.round(total * 10) / 10;

  const reasons: string[] = [];
  if (required.length)
    reasons.push(
      `Skills: you have ${matchedSkills.length} of ${required.length} required skills${matchedSkills.length ? ` (${matchedSkills.slice(0, 6).join(", ")})` : ""}.`,
    );
  else
    reasons.push(
      "This posting lists no recognisable required skills, so the score relies on text similarity and qualifications.",
    );
  if (missingSkills.length) reasons.push(`Missing: ${missingSkills.slice(0, 8).join(", ")}.`);
  reasons.push(
    `Text similarity (TF-IDF cosine = ${cos.toFixed(2)}) between your resume/profile and the job description contributes ${Math.round(simScore)}% of that component.`,
  );
  for (const e of eligibility)
    if (!e.ok)
      reasons.push(`Not eligible — ${e.label}: needs ${e.required}, you have ${e.actual}.`);
  if (eligible) reasons.push("You meet all stated eligibility requirements.");

  return {
    score,
    eligible,
    eligibility,
    matchedSkills,
    missingSkills,
    reasons,
    breakdown: {
      skills: {
        score: skillScore === null ? null : Math.round(skillScore * 10) / 10,
        weight: w.skills,
      },
      similarity: {
        score: Math.round(simScore * 10) / 10,
        weight: w.similarity,
        cosine: Math.round(cos * 1000) / 1000,
      },
      qualifications: { score: Math.round(qualScore * 10) / 10, weight: w.qualifications },
    },
    methods:
      "Skills & eligibility: rule-based. Text similarity: TF-IDF + cosine similarity (no neural model).",
  };
}
