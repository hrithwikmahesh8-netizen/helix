import { query, one } from "../db/pool.js";
import { parseJson } from "../utils/helpers.js";
import { computeMatch, jobSkillsFromText } from "./matcher.js";

export const JOB_SELECT = `
  SELECT j.*, c.name AS company_name, c.industry AS company_industry, c.location AS company_location, c.contact_email AS company_email
  FROM jobs j JOIN companies c ON c.id = j.company_id`;

export function shapeJob(row: any, skills: string[] = []) {
  return {
    id: row.id,
    companyId: row.company_id,
    companyName: row.company_name,
    companyIndustry: row.company_industry,
    companyEmail: row.company_email,
    driveId: row.drive_id,
    title: row.title,
    description: row.description,
    jobType: row.job_type,
    location: row.location,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    minCgpa: row.min_cgpa,
    eligibleDegrees: parseJson(row.eligible_degrees, []),
    eligibleYears: parseJson(row.eligible_years, []),
    applicationRequirements: row.application_requirements,
    deadline: String(row.deadline).slice(0, 10),
    status: row.status,
    createdAt: row.created_at,
    requiredSkills: skills,
  };
}

export async function skillsForJobs(jobIds: any[]): Promise<Map<any, string[]>> {
  if (!jobIds.length) return new Map();
  const rows = await query(
    "SELECT job_id, skill FROM job_required_skills WHERE job_id IN (?) ORDER BY skill",
    [jobIds],
  );
  const m = new Map<any, string[]>();
  for (const r of rows) {
    if (!m.has(r.job_id)) m.set(r.job_id, []);
    m.get(r.job_id)!.push(r.skill);
  }
  return m;
}

export async function getJob(id: any) {
  const row = await one(`${JOB_SELECT} WHERE j.id = ?`, [id]);
  if (!row) return null;
  const m = await skillsForJobs([id]);
  return shapeJob(row, m.get(id) || []);
}

// Writes the explicit skills + skills extracted from the description. Call inside a transaction (q).
export async function saveJobSkills(
  q: any,
  jobId: any,
  title: string,
  description: string,
  explicitSkills: string[],
) {
  await q("DELETE FROM job_required_skills WHERE job_id = ?", [jobId]);
  const seen = new Set<string>();
  for (const s of explicitSkills) {
    if (seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    await q("INSERT INTO job_required_skills (job_id, skill, source) VALUES (?,?,?)", [
      jobId,
      s,
      "explicit",
    ]);
  }
  for (const s of jobSkillsFromText(title, description)) {
    if (seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    await q("INSERT INTO job_required_skills (job_id, skill, source) VALUES (?,?,?)", [
      jobId,
      s,
      "extracted",
    ]);
  }
}

export async function corpusTexts(): Promise<string[]> {
  const rows = await query(
    "SELECT title, description FROM jobs WHERE status = 'open' ORDER BY id DESC LIMIT 300",
  );
  return rows.map((r: any) => `${r.title}\n${r.description}`);
}

export const matchForJob = (student: any, job: any, corpus: string[]) =>
  computeMatch({ student, job, corpusTexts: corpus });
