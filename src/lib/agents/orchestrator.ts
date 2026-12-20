// Runs the five agents as one pipeline and records what each one did.
import type { Job, StudentProfile } from "../types";
import { runAtsAgent, type AtsReport } from "./ats-agent";
import { skillGapReport, type GapItem } from "./gap-agent";
import { matchJob, rankJobsForStudent, type JobMatch } from "./matching-agent";
import { parseResume, type ParsedResume } from "./parsing-agent";
import { extractSkills, type SkillExtraction } from "./skill-agent";

export type AgentId = "parsing" | "skills" | "ats" | "matching" | "gaps";

export interface AgentRun {
  id: AgentId;
  name: string;
  ms: number;
  summary: string;
  lines: string[];
}

export interface PipelineResult {
  parsed: ParsedResume;
  skills: SkillExtraction;
  ats: AtsReport;
  target: JobMatch;
  ranked: { job: Job; match: JobMatch }[];
  gaps: GapItem[];
  averageMatch: number;
  runs: AgentRun[];
}

const time = <T>(fn: () => T): [T, number] => {
  const t = performance.now();
  const v = fn();
  return [v, Math.max(1, Math.round(performance.now() - t))];
};

export function runPipeline(input: {
  text: string;
  profile: StudentProfile;
  jobs: Job[];
  target: Job;
}): PipelineResult {
  const { text, profile, jobs, target } = input;
  const [parsed, t1] = time(() => parseResume(text));
  const [skills, t2] = time(() => extractSkills(text, parsed));
  const targetKeywords = [...target.skills, ...target.niceToHave];
  const [ats, t3] = time(() => runAtsAgent(text, parsed, targetKeywords));
  const enriched: StudentProfile = {
    ...profile,
    resumeText: text,
    skills: [
      ...new Set([
        ...profile.skills,
        ...skills.skills.filter((s) => s.confidence >= 0.6 || s.implied).map((s) => s.name),
      ]),
    ],
  };
  const [matches, t4] = time(() => ({
    target: matchJob(enriched, target),
    ranked: rankJobsForStudent(
      enriched,
      jobs.filter((j) => j.status === "open"),
    ),
  }));
  const [gap, t5] = time(() => skillGapReport(enriched, jobs));

  const runs: AgentRun[] = [
    {
      id: "parsing",
      name: "Resume Parsing Agent",
      ms: t1,
      summary: `${parsed.completeness}% of expected fields found`,
      lines: [
        `Name: ${parsed.name || "not detected"}${parsed.headline ? ` · ${parsed.headline}` : ""}`,
        `Sections: ${parsed.sections.map((s) => s.key).join(", ") || "none detected"}`,
        `${parsed.education.length} education · ${parsed.experience.length} experience · ${parsed.projects.length} projects`,
      ],
    },
    {
      id: "skills",
      name: "Skill Extraction Agent",
      ms: t2,
      summary: `${skills.skills.length} skills (${skills.skills.filter((s) => s.implied).length} inferred)`,
      lines: [
        `Top: ${
          skills.skills
            .slice(0, 6)
            .map((s) => s.name)
            .join(", ") || "none"
        }`,
        skills.unproven.length
          ? `Listed but unproven in projects/experience: ${skills.unproven.slice(0, 5).join(", ")}`
          : "Every listed skill is backed by a project or experience bullet.",
      ],
    },
    {
      id: "ats",
      name: "ATS Analysis Agent",
      ms: t3,
      summary: `ATS score ${ats.total}/100 for ${target.title}`,
      lines: [
        ...ats.categories.map((c) => `${c.label}: ${c.score}`),
        `${ats.tips.length} improvement tip(s) generated`,
      ],
    },
    {
      id: "matching",
      name: "Job Matching Agent",
      ms: t4,
      summary: `${matches.target.score}% match · ${matches.ranked.filter((r) => r.match.score >= 70).length} roles ≥ 70%`,
      lines: matches.target.reasons.slice(0, 4),
    },
    {
      id: "gaps",
      name: "Skill-Gap Analysis Agent",
      ms: t5,
      summary: gap.gaps.length
        ? `Top gap: ${gap.gaps[0]!.skill} (+${gap.gaps[0]!.uplift} pts avg match)`
        : "No skill gaps across open jobs",
      lines: gap.gaps
        .slice(0, 3)
        .map((g) => `${g.skill} → +${g.uplift} avg match, wanted by ${g.demand} role(s)`),
    },
  ];
  return {
    parsed,
    skills,
    ats,
    target: matches.target,
    ranked: matches.ranked,
    gaps: gap.gaps,
    averageMatch: gap.averageMatch,
    runs,
  };
}
