// Agent 2 — Skill Extraction. Alias-aware ontology scan + context scoring +
// inference of implied skills (Express ⇒ Node.js ⇒ JavaScript).
import { getSkill, impliedBy, scanSkills, type SkillCategory } from "./ontology";
import { sectionAt, type ParsedResume } from "./parsing-agent";

export interface ExtractedSkill {
  name: string;
  category: SkillCategory;
  mentions: number;
  /** 0-1: how strongly the resume evidences the skill */
  confidence: number;
  /** where the skill is evidenced */
  evidence: ("skills" | "experience" | "projects" | "other")[];
  implied: boolean;
  impliedFrom?: string;
}

export interface SkillExtraction {
  skills: ExtractedSkill[];
  byCategory: Record<string, ExtractedSkill[]>;
  /** skills listed but never backed by a project or experience bullet */
  unproven: string[];
}

export function extractSkills(text: string, parsed: ParsedResume): SkillExtraction {
  const hits = scanSkills(text);
  const out = new Map<string, ExtractedSkill>();
  for (const h of hits) {
    const where = new Set<ExtractedSkill["evidence"][number]>();
    for (const p of h.positions) {
      const s = sectionAt(parsed, p);
      where.add(
        s === "skills"
          ? "skills"
          : s === "experience"
            ? "experience"
            : s === "projects"
              ? "projects"
              : "other",
      );
    }
    const applied = where.has("experience") || where.has("projects");
    let conf = 0.45;
    if (where.has("skills")) conf += 0.2;
    if (applied) conf += 0.25;
    if (h.positions.length >= 2) conf += 0.1;
    out.set(h.name, {
      name: h.name,
      category: h.category,
      mentions: h.positions.length,
      confidence: Math.min(1, conf),
      evidence: [...where],
      implied: false,
    });
  }
  // inference pass
  for (const s of [...out.values()]) {
    for (const imp of impliedBy(s.name)) {
      if (out.has(imp)) continue;
      const cat = getSkill(imp)?.category;
      if (cat)
        out.set(imp, {
          name: imp,
          category: cat,
          mentions: 0,
          confidence: 0.4,
          evidence: [],
          implied: true,
          impliedFrom: s.name,
        });
    }
  }
  const skills = [...out.values()].sort(
    (a, b) =>
      Number(a.implied) - Number(b.implied) ||
      b.confidence - a.confidence ||
      a.name.localeCompare(b.name),
  );
  const byCategory: Record<string, ExtractedSkill[]> = {};
  for (const s of skills) (byCategory[s.category] ??= []).push(s);
  const unproven = skills
    .filter(
      (s) =>
        !s.implied &&
        s.evidence.length > 0 &&
        !s.evidence.includes("experience") &&
        !s.evidence.includes("projects"),
    )
    .map((s) => s.name);
  return { skills, byCategory, unproven };
}
