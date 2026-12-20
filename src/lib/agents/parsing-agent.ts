// Agent 1 — Resume Parsing. Rule-based NLP: section segmentation, entity
// extraction (contact, education, experience, projects). Deterministic, offline.

export type SectionKey =
  | "summary"
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications"
  | "achievements";

export interface ParsedEducation {
  degree: string;
  institution: string;
  period: string;
  score: string;
  raw: string;
}
export interface ParsedExperience {
  title: string;
  org: string;
  period: string;
  bullets: string[];
}
export interface ParsedProject {
  name: string;
  description: string;
  bullets: string[];
}

export interface ParsedResume {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  summary: string;
  education: ParsedEducation[];
  experience: ParsedExperience[];
  projects: ParsedProject[];
  certifications: string[];
  achievements: string[];
  skillsLine: string[];
  /** character ranges of every detected section, used by the skill agent */
  sections: { key: SectionKey; start: number; end: number }[];
  wordCount: number;
  /** 0-100: how many of the expected fields were found */
  completeness: number;
}

const HEADINGS: Record<SectionKey, string[]> = {
  summary: [
    "summary",
    "professional summary",
    "profile",
    "objective",
    "career objective",
    "about me",
    "about",
  ],
  education: [
    "education",
    "academic background",
    "academics",
    "educational qualifications",
    "qualifications",
    "academic qualifications",
  ],
  experience: [
    "experience",
    "work experience",
    "professional experience",
    "internships",
    "internship experience",
    "internship",
    "employment",
    "work history",
  ],
  projects: [
    "projects",
    "academic projects",
    "personal projects",
    "key projects",
    "project work",
    "project experience",
  ],
  skills: [
    "skills",
    "technical skills",
    "key skills",
    "core competencies",
    "technologies",
    "tech stack",
    "skills and tools",
    "skills & tools",
    "technical proficiency",
  ],
  certifications: [
    "certifications",
    "certificates",
    "licenses & certifications",
    "licenses and certifications",
    "courses",
    "courses & certifications",
  ],
  achievements: [
    "achievements",
    "awards",
    "honors",
    "honours",
    "accomplishments",
    "extracurricular",
    "achievements & awards",
    "positions of responsibility",
    "awards & achievements",
  ],
};

const HEADING_LOOKUP = new Map<string, SectionKey>();
for (const [k, list] of Object.entries(HEADINGS))
  for (const h of list) HEADING_LOOKUP.set(h, k as SectionKey);

const BULLET = /^\s*[-•*▪●·–—◦►]\s+/;
const DATE_RANGE =
  /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(19|20)\d{2}\s*(?:[-–—]|to)\s*(?:((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(?:(19|20)\d{2}|present|current|ongoing))/i;
const DEGREE =
  /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc|b\.?\s?c\.?\s?a|b\.?\s?com|m\.?\s?tech|m\.?\s?e\.?|m\.?\s?sc|m\.?\s?c\.?\s?a|mba|ph\.?d|bachelor[a-z' ]*|master[a-z' ]*|diploma|higher secondary|senior secondary|class (?:x|xii|10|12)|hsc|ssc|intermediate)\b/i;
const ROLE =
  /\b(intern|engineer|developer|analyst|trainee|associate|scientist|designer|consultant|manager|lead|architect|researcher|assistant|administrator|programmer|member|volunteer|coordinator)\b/i;
const INSTITUTION =
  /\b(institute|university|college|school|academy|polytechnic|iit|nit|vidyalaya|campus)\b/i;

const cleanLine = (l: string) => l.replace(/\s+/g, " ").trim();
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

function headingOf(line: string): { key: SectionKey; rest: string } | null {
  const t = cleanLine(line);
  if (!t || t.length > 60) return null;
  const bare = t
    .replace(/[:：\-–—_|]+$/g, "")
    .replace(/^[\s\-–—_|•*]+/, "")
    .trim()
    .toLowerCase();
  const direct = HEADING_LOOKUP.get(bare);
  if (direct) return { key: direct, rest: "" };
  const m = t.match(/^([A-Za-z &/]{3,40}?)\s*[:：]\s*(.+)$/);
  if (m) {
    const key = HEADING_LOOKUP.get(m[1]!.trim().toLowerCase());
    if (key) return { key, rest: m[2]! };
  }
  return null;
}

export function parseResume(raw: string): ParsedResume {
  const text = raw.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const lines = text.split("\n");
  const offsets: number[] = [];
  let acc = 0;
  for (const l of lines) {
    offsets.push(acc);
    acc += l.length + 1;
  }

  // 1) segment into sections
  const marks: { key: SectionKey; line: number; rest: string }[] = [];
  lines.forEach((l, i) => {
    const h = headingOf(l);
    if (h) marks.push({ key: h.key, line: i, rest: h.rest });
  });
  const sections = marks.map((m, i) => {
    const next = marks[i + 1];
    return { key: m.key, start: offsets[m.line]!, end: next ? offsets[next.line]! : text.length };
  });
  const body = (key: SectionKey): string[] => {
    const out: string[] = [];
    marks.forEach((m, i) => {
      if (m.key !== key) return;
      if (m.rest) out.push(m.rest);
      const end = marks[i + 1]?.line ?? lines.length;
      for (let n = m.line + 1; n < end; n++) out.push(lines[n]!);
    });
    return out.map(cleanLine).filter(Boolean);
  };
  const headLines = lines
    .slice(0, marks[0]?.line ?? Math.min(lines.length, 6))
    .map(cleanLine)
    .filter(Boolean);

  // 2) contact entities
  const email = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0] ?? "";
  const phone =
    text.match(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}\b/)?.[0]?.trim() ??
    "";
  const linkedin = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s,;)]+/i)?.[0] ?? "";
  const github = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s,;)]+/i)?.[0] ?? "";

  // 3) name + headline from the header block
  let name = "";
  let headline = "";
  const first = headLines[0] ?? "";
  if (first) {
    const [n, ...rest] = first.split(/\s+[—–|]\s+|\s+-\s+/);
    const cand = (n ?? "").trim();
    if (
      /^[A-Za-z][A-Za-z.' ]{1,40}$/.test(cand) &&
      cand.split(" ").length <= 4 &&
      !headingOf(cand)
    ) {
      name = cand === cand.toUpperCase() ? titleCase(cand) : cand;
      headline = rest.join(" — ").trim();
    }
  }
  const location =
    headLines
      .slice(0, 4)
      .map(
        (l) => l.match(/\b([A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+)?,\s*(?:India|[A-Z][a-zA-Z]+))\b/)?.[1],
      )
      .find(Boolean) ?? "";

  // 4) education
  const eduLines = body("education");
  const education: ParsedEducation[] = [];
  for (const l of eduLines) {
    const isDegree = DEGREE.test(l);
    if (isDegree || (!education.length && eduLines.length)) {
      if (!isDegree && education.length) continue;
      education.push({ degree: "", institution: "", period: "", score: "", raw: l });
    } else if (education.length) {
      education[education.length - 1]!.raw += ` ${l}`;
    }
  }
  for (const e of education) {
    e.degree = e.raw.match(DEGREE) ? cleanLine(e.raw.split(/[,(—–|]| - /)[0]!.trim()) : "";
    const period = e.raw.match(DATE_RANGE)?.[0] ?? e.raw.match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
    e.period = period;
    const score =
      e.raw.match(/(?:cgpa|gpa)\s*[:-]?\s*(\d+(?:\.\d+)?)(?:\s*\/\s*\d+)?/i)?.[0] ??
      e.raw.match(/\b\d{2}(?:\.\d+)?\s*%/)?.[0] ??
      "";
    e.score = score;
    const parts = e.raw
      .split(/\s*[,—–|]\s*|\s+-\s+/)
      .map((p) =>
        p
          .replace(DATE_RANGE, "")
          .replace(/\([^)]*\)/g, "")
          .trim(),
      )
      .filter(Boolean);
    e.institution =
      parts.find((p) => INSTITUTION.test(p)) ??
      parts.find((p) => !DEGREE.test(p) && !/cgpa|gpa|%/i.test(p)) ??
      "";
  }

  // 5) experience
  const experience: ParsedExperience[] = [];
  for (const l of body("experience")) {
    if (BULLET.test(l)) {
      experience[experience.length - 1]?.bullets.push(l.replace(BULLET, ""));
      continue;
    }
    const looksHeader = DATE_RANGE.test(l) || ROLE.test(l) || /\((?:[^)]*\d{4}[^)]*)\)/.test(l);
    if (looksHeader || !experience.length) {
      const period = l.match(DATE_RANGE)?.[0] ?? l.match(/\(([^)]*\d{4}[^)]*)\)/)?.[1] ?? "";
      const stripped = l
        .replace(DATE_RANGE, "")
        .replace(/\([^)]*\)/g, "")
        .replace(/[|—–]\s*$/, "")
        .trim();
      const parts = stripped
        .split(/\s+[—–|@]\s+|,\s+|\s+at\s+/)
        .map((p) => p.trim())
        .filter(Boolean);
      const roleFirst = ROLE.test(parts[0] ?? "");
      experience.push({
        title: (roleFirst ? parts[0] : parts[1]) ?? parts[0] ?? "",
        org: (roleFirst ? parts[1] : parts[0]) ?? "",
        period,
        bullets: [],
      });
    } else {
      experience[experience.length - 1]!.bullets.push(l);
    }
  }

  // 6) projects
  const projects: ParsedProject[] = [];
  for (const l of body("projects")) {
    if (BULLET.test(l)) {
      projects[projects.length - 1]?.bullets.push(l.replace(BULLET, ""));
      continue;
    }
    if (projects.length && /^[a-z]/.test(l)) {
      projects[projects.length - 1]!.description += ` ${l}`;
      continue;
    }
    const m = l.match(/^(.{2,60}?)\s*(?:[—–:]| - )\s*(.+)$/);
    projects.push({ name: (m?.[1] ?? l).trim(), description: (m?.[2] ?? "").trim(), bullets: [] });
  }

  const list = (key: SectionKey) =>
    body(key)
      .map((l) => l.replace(BULLET, ""))
      .flatMap((l) => (l.length > 140 ? [l] : l.split(/;\s+/)))
      .filter(Boolean);
  const skillsLine = body("skills")
    .flatMap((l) => l.replace(/^[A-Za-z &/]{2,30}:\s*/, "").split(/[,|•;·]/))
    .map((s) => s.trim())
    .filter((s) => s && s.length < 40);
  const summaryBody = body("summary").join(" ");

  const parsed: ParsedResume = {
    name,
    headline,
    email,
    phone,
    location,
    linkedin,
    github,
    summary: summaryBody,
    education,
    experience,
    projects,
    certifications: list("certifications"),
    achievements: list("achievements"),
    skillsLine,
    sections,
    wordCount: text.split(/\s+/).filter(Boolean).length,
    completeness: 0,
  };
  const checks = [
    name,
    email,
    phone,
    education.length,
    experience.length || projects.length,
    projects.length,
    skillsLine.length,
    linkedin || github,
    summaryBody || headline,
  ];
  parsed.completeness = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return parsed;
}

/** Which section a character offset falls in. */
export function sectionAt(parsed: ParsedResume, pos: number): SectionKey | null {
  return parsed.sections.find((s) => pos >= s.start && pos < s.end)?.key ?? null;
}
