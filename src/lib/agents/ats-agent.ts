// Agent 3 — ATS Analysis. Scores keyword fit, structure, impact, verbs,
// readability and length (see lib/ats.ts), runs parser-level checks, and turns
// every weakness into a prioritised tip with an estimated score gain.
import { analyzeResume, bulletsOf, WEAK_PHRASES, type AtsResult } from "../ats";
import type { ParsedResume } from "./parsing-agent";

export interface AtsCheck {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}
export interface AtsTip {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  gain: number;
}
export interface AtsReport extends AtsResult {
  checks: AtsCheck[];
  tips: AtsTip[];
}

const sev = (gain: number): AtsTip["severity"] =>
  gain >= 6 ? "high" : gain >= 3 ? "medium" : "low";

export function runAtsAgent(
  text: string,
  parsed: ParsedResume,
  targetKeywords: string[],
): AtsReport {
  const base = analyzeResume(text, targetKeywords);
  const cat = (k: string) => base.categories.find((c) => c.key === k)!;
  const gainOf = (k: string, factor = 0.6) => {
    const c = cat(k);
    return Math.max(1, Math.round(c.weight * (100 - c.score) * factor));
  };

  const checks: AtsCheck[] = [
    {
      key: "email",
      label: "Email address",
      ok: !!parsed.email,
      detail: parsed.email || "No email found",
    },
    {
      key: "phone",
      label: "Phone number",
      ok: !!parsed.phone,
      detail: parsed.phone || "No phone number found",
    },
    {
      key: "links",
      label: "LinkedIn / GitHub",
      ok: !!(parsed.linkedin || parsed.github),
      detail: parsed.linkedin || parsed.github || "No profile links found",
    },
    {
      key: "education",
      label: "Education with score",
      ok: parsed.education.some((e) => e.score),
      detail: parsed.education[0]?.score || "CGPA / percentage not detected",
    },
    {
      key: "experience",
      label: "Experience or projects",
      ok: parsed.experience.length + parsed.projects.length > 0,
      detail: `${parsed.experience.length} experience · ${parsed.projects.length} projects`,
    },
    {
      key: "skills",
      label: "Skills section",
      ok: parsed.skillsLine.length >= 4,
      detail: `${parsed.skillsLine.length} skills listed`,
    },
    {
      key: "summary",
      label: "Summary or headline",
      ok: !!(parsed.summary || parsed.headline),
      detail: parsed.headline || parsed.summary.slice(0, 60) || "No headline detected",
    },
  ];

  const tips: AtsTip[] = [];
  const push = (id: string, title: string, detail: string, gain: number) =>
    tips.push({ id, title, detail, gain, severity: sev(gain) });

  if (base.credibility < 0.6) {
    push(
      "credibility",
      "Add recognisable content",
      `Few skills, action verbs, education or results were detected, so the score was cut from ${base.rawTotal} to ${base.total}. Describe real projects, tools and outcomes.`,
      Math.max(1, base.rawTotal - base.total),
    );
  }
  if (base.missingKeywords.length) {
    push(
      "keywords",
      `Add ${base.missingKeywords.slice(0, 3).join(", ")}`,
      `${base.missingKeywords.length} target skill(s) never appear. Only claim skills you can defend — mention them in a project or internship bullet, not just the skills list.`,
      gainOf("keywords", 0.7),
    );
  }
  const metricCount = Number(cat("impact").detail.split(" ")[0]);
  if (metricCount < 4)
    push(
      "impact",
      "Quantify your results",
      `Only ${metricCount} measurable result(s). Add numbers: users served, % faster, records processed, team size.`,
      gainOf("impact"),
    );
  if (cat("verbs").score < 80)
    push(
      "verbs",
      "Lead with stronger verbs",
      "Open bullets with Built, Designed, Optimized, Deployed, Reduced.",
      gainOf("verbs"),
    );
  const weak = WEAK_PHRASES.filter((p) => text.toLowerCase().includes(p));
  if (weak.length)
    push(
      "weak",
      "Replace passive phrases",
      `Found “${weak.join("”, “")}”. Say what you did and what changed instead.`,
      3,
    );
  const long = bulletsOf(text).filter((b) => b.split(/\s+/).length > 30);
  if (long.length)
    push(
      "long",
      "Split long bullets",
      `${long.length} bullet(s) exceed 30 words. Aim for one idea in 12–22 words.`,
      gainOf("readability"),
    );
  if (cat("sections").score < 100)
    push(
      "sections",
      "Use standard section headings",
      "ATS parsers look for Education, Experience, Projects and Skills. Avoid creative titles like “My Journey”.",
      gainOf("sections"),
    );
  if (base.wordCount < 150)
    push(
      "thin",
      "Expand the content",
      "Under 150 words is too thin for a reliable parse. Describe projects as problem → approach → result.",
      gainOf("length"),
    );
  if (base.wordCount > 800)
    push(
      "wordy",
      "Trim to one page",
      "Over 800 words. Cut older or weaker items.",
      gainOf("length"),
    );
  for (const c of checks) {
    if (c.ok) continue;
    const msg: Record<string, string> = {
      email: "Recruiters and ATS forms need a contact email at the top.",
      phone: "Add a phone number with country code.",
      links: "Link a GitHub or LinkedIn profile — projects are verifiable evidence.",
      education: "Add CGPA or percentage next to each degree; many drives filter on it.",
      skills: "List at least 4–6 core skills under a clear “Skills” heading.",
      summary: "Add a one-line headline such as “Full-stack developer · data-heavy products”.",
      experience: "Add internships, projects or coursework with outcomes.",
    };
    push(`chk-${c.key}`, `Missing: ${c.label.toLowerCase()}`, msg[c.key] ?? "", 2);
  }
  tips.sort((a, b) => b.gain - a.gain);

  return { ...base, checks, tips };
}
