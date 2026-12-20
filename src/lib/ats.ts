// Transparent ATS scoring core. Every point is explainable and runs in the
// browser on plain text. The ATS agent (agents/ats-agent.ts) wraps this with
// structural checks and prioritised, quantified tips.
import { scanSkills, SKILL_NAMES } from "./agents/ontology";
import { parseResume } from "./agents/parsing-agent";

export interface AtsCategory {
  key: "sections" | "keywords" | "impact" | "verbs" | "readability" | "length";
  label: string;
  score: number; // 0-100
  weight: number; // share of total
  detail: string;
}

export interface AtsResult {
  total: number;
  /** weighted score before the content-credibility adjustment */
  rawTotal: number;
  /** 0-1: how much recognisable resume content was found (skills, verbs, entities, results) */
  credibility: number;
  categories: AtsCategory[];
  extractedSkills: string[];
  missingKeywords: string[];
  suggestions: string[];
  wordCount: number;
}

export const SKILL_LEXICON = SKILL_NAMES;

const SECTIONS = [
  "education",
  "experience",
  "projects",
  "skills",
  "certifications",
  "achievements",
];
const VERBS = [
  "built",
  "designed",
  "led",
  "developed",
  "implemented",
  "optimized",
  "optimised",
  "launched",
  "reduced",
  "improved",
  "automated",
  "deployed",
  "architected",
  "shipped",
  "created",
  "engineered",
  "integrated",
  "migrated",
  "increased",
  "analysed",
  "analyzed",
];
export const WEAK_PHRASES = [
  "responsible for",
  "worked on",
  "helped with",
  "helped to",
  "assisted in",
  "involved in",
  "duties included",
  "tasked with",
];

const BULLET_PREFIX = /^\s*[-•*▪●·–◦►]\s*/;

export function bulletsOf(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => BULLET_PREFIX.test(l) || l.split(/\s+/).length >= 7)
    .map((l) => l.replace(BULLET_PREFIX, ""))
    .filter((l) => l.length > 12);
}

export function readabilityOf(text: string) {
  const bullets = bulletsOf(text);
  if (bullets.length === 0) return { score: 40, avgWords: 0, longShare: 0, count: 0 };
  const lens = bullets.map((b) => b.split(/\s+/).length);
  const avgWords = lens.reduce((a, b) => a + b, 0) / lens.length;
  const longShare = lens.filter((n) => n > 30).length / lens.length;
  const dist = avgWords < 8 ? 8 - avgWords : avgWords > 24 ? avgWords - 24 : 0;
  const score = Math.max(0, Math.min(100, Math.round(100 - dist * 5 - longShare * 40)));
  return { score, avgWords: Math.round(avgWords * 10) / 10, longShare, count: bullets.length };
}

export function analyzeResume(text: string, targetKeywords: string[]): AtsResult {
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // A section only counts when its heading is on its own line AND real text follows it.
  const parsed = parseResume(text);
  const foundSections = [
    ...new Set(
      parsed.sections
        .filter((sec) => text.slice(sec.start, sec.end).split(/\s+/).filter(Boolean).length >= 5)
        .map((sec) => sec.key as string),
    ),
  ];
  const sectionsScore = Math.round((Math.min(foundSections.length, 5) / 5) * 100);

  const extractedSkills = scanSkills(text).map((h) => h.name);
  const have = new Set(extractedSkills.map((s) => s.toLowerCase()));
  const targetHit = targetKeywords.filter((k) => have.has(k.toLowerCase()));
  const missingKeywords = targetKeywords.filter((k) => !targetHit.includes(k));
  const keywordsScore = targetKeywords.length
    ? Math.round((targetHit.length / targetKeywords.length) * 100)
    : 0;

  const metrics = (text.match(/\b\d+(\.\d+)?\s?(%|x|k|\+|ms|users|students)/gi) ?? []).length;
  const impactScore = Math.min(100, metrics * 20);

  const verbHits = VERBS.filter((v) => lower.includes(v)).length;
  const verbsScore = Math.min(100, Math.round((verbHits / 6) * 100));

  const read = readabilityOf(text);
  const lengthScore =
    wordCount < 150 ? Math.round((wordCount / 150) * 60) : wordCount <= 800 ? 100 : 70;

  const categories: AtsCategory[] = [
    {
      key: "keywords",
      label: "Keyword match",
      score: keywordsScore,
      weight: 0.3,
      detail: `${targetHit.length}/${targetKeywords.length} target skills found`,
    },
    {
      key: "sections",
      label: "Structure",
      score: sectionsScore,
      weight: 0.2,
      detail: `${foundSections.length} standard sections detected`,
    },
    {
      key: "impact",
      label: "Quantified impact",
      score: impactScore,
      weight: 0.18,
      detail: `${metrics} measurable results`,
    },
    {
      key: "verbs",
      label: "Action verbs",
      score: verbsScore,
      weight: 0.12,
      detail: `${verbHits} strong verbs used`,
    },
    {
      key: "readability",
      label: "Readability",
      score: read.score,
      weight: 0.12,
      detail: read.count
        ? `${read.count} statements, avg ${read.avgWords} words (ideal 8–24)`
        : "No bullet-style statements found",
    },
    {
      key: "length",
      label: "Length",
      score: lengthScore,
      weight: 0.08,
      detail: `${wordCount} words (ideal 150–800)`,
    },
  ];
  const rawTotal = Math.round(categories.reduce((acc, c) => acc + c.score * c.weight, 0));
  // Gibberish can still earn "structure" or "length" points, so scale the total by how much
  // recognisable content exists: skills, action verbs, parsed entities and measurable results.
  const evidence =
    Math.min(extractedSkills.length, 6) +
    Math.min(verbHits, 3) +
    (parsed.education.length ? 1 : 0) +
    (parsed.email ? 1 : 0) +
    (parsed.experience.length || parsed.projects.length ? 1 : 0) +
    Math.min(metrics, 2);
  const credibility = Math.max(0, Math.min(1, evidence / 8));
  const total = Math.round(rawTotal * (0.2 + 0.8 * credibility));

  const suggestions: string[] = [];
  if (missingKeywords.length)
    suggestions.push(
      `Add evidence of ${missingKeywords.slice(0, 3).join(", ")} — they appear in your target roles but not in your resume.`,
    );
  if (metrics < 4)
    suggestions.push(
      "Quantify outcomes: add numbers like “reduced load time by 40%” or “served 2k users”.",
    );
  if (verbHits < 5)
    suggestions.push("Open bullets with action verbs such as Built, Led, Optimized, Shipped.");
  if (credibility < 0.6)
    suggestions.unshift(
      "Very little recognisable content was found (skills, action verbs, education, results). Write real details before optimising anything else.",
    );
  const missingSections = SECTIONS.slice(0, 4).filter((s) => !foundSections.includes(s));
  if (missingSections.length)
    suggestions.push(`Add clearly titled sections: ${missingSections.join(", ")}.`);
  if (wordCount > 800) suggestions.push("Trim to one page — recruiters skim for about 7 seconds.");
  if (wordCount < 150)
    suggestions.push("Your resume is thin. Expand projects with problem → approach → result.");

  return {
    total,
    rawTotal,
    credibility,
    categories,
    extractedSkills,
    missingKeywords,
    suggestions,
    wordCount,
  };
}
