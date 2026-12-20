// Builds the "student" object consumed by the matcher from verified profile data + the resume's effective (student-corrected) skills.
import { one } from "../db/pool.js";
import { parseJson } from "../utils/helpers.js";
import { canonicalList } from "./skills.js";
import { unpackAnalysis } from "./resumeService.js";

export async function loadStudentContext(studentId, resumeId = null) {
  const p = await one("SELECT * FROM student_profiles WHERE user_id = ?", [studentId]);
  const ra = await one(
    `SELECT ra.* FROM resume_analyses ra JOIN resumes r ON r.id = ra.resume_id
     WHERE r.student_id = ? AND ra.status = 'ok' ${resumeId ? "AND r.id = ?" : ""} ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
    resumeId ? [studentId, resumeId] : [studentId],
  );
  const an = ra ? unpackAnalysis(ra) : null;
  const profileSkills = parseJson(p?.skills_json, []);
  const projects = parseJson(p?.projects_json, []);
  const profileText = [
    p?.headline,
    ...projects.map((x) => `${x.title || ""} ${x.description || ""}`),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    profile: p,
    analysis: an,
    resumeId: ra ? ra.resume_id : null,
    student: {
      cgpa: p?.cgpa ?? null,
      degree: p?.degree ?? null,
      graduationYear: p?.graduation_year ?? null,
      headline: p?.headline || "",
      skills: canonicalList([...profileSkills, ...(an?.effectiveSkills || [])]),
      text: [profileText, ra?.extracted_text || ""].join("\n"),
    },
  };
}

export async function loadStudentResumeText(resumeId) {
  const r = await one("SELECT extracted_text FROM resume_analyses WHERE resume_id = ?", [resumeId]);
  return r?.extracted_text || "";
}
