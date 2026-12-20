// Orchestrates: extract text -> parse -> ATS -> persist. Also gives the "effective" (student-corrected) skill list.
import { query, one } from "../db/pool.js";
import { extractText, parseResume, MIN_TEXT_CHARS } from "./resumeParser.js";
import { computeAts } from "./ats.js";
import { parseJson, toJson } from "../utils/helpers.js";
import { canonicalList } from "./skills.js";

export async function analyseFile({ filePath, mime, job = null }) {
  let extracted;
  try {
    extracted = await extractText(filePath, mime);
  } catch (e) {
    return {
      status: "failed",
      message:
        "The file could not be read. It may be corrupted or password-protected. Please upload a different copy.",
    };
  }
  if (!extracted.text || extracted.text.length < MIN_TEXT_CHARS) {
    return {
      status: "needs_ocr",
      message:
        "No readable text was found. This looks like a scanned or image-only document. OCR (optical character recognition) was attempted but did not recover usable text. Please upload a text-based PDF or a DOCX exported directly from Word/Google Docs.",
      text: extracted.text || "",
    };
  }
  const parsed = parseResume(extracted.text, extracted.pages, {
    tables: extracted.tables,
    listItems: extracted.listItems,
  });
  const skillNames = parsed.skills.map((s) => s.name);
  const ats = computeAts({ text: extracted.text, parsed, skillNames, job });
  return { status: "ok", text: extracted.text, parsed, ats };
}

export function packAnalysis(a) {
  const { _sectionText, ...parsed } = a.parsed || {};
  return {
    extracted_json: toJson(parsed),
    ats_score: a.ats?.score ?? null,
    breakdown_json: toJson(
      a.ats
        ? {
            components: a.ats.components,
            rating: a.ats.rating,
            context: a.ats.context,
            disclaimer: a.ats.disclaimer,
          }
        : null,
    ),
    issues_json: toJson(a.ats?.issues || []),
    recommendations_json: toJson(a.ats?.recommendations || []),
  };
}

export function unpackAnalysis(row) {
  if (!row) return null;
  const extracted = parseJson(row.extracted_json, {});
  const corrected = parseJson(row.corrected_json, null);
  const bd = parseJson(row.breakdown_json, {});
  return {
    id: row.id,
    resumeId: row.resume_id,
    status: row.status,
    statusMessage: row.status_message,
    atsScore: row.ats_score,
    rating: bd.rating,
    components: bd.components || [],
    context: bd.context || null,
    disclaimer: bd.disclaimer,
    issues: parseJson(row.issues_json, []),
    recommendations: parseJson(row.recommendations_json, []),
    extracted,
    corrected,
    createdAt: row.created_at,
    effectiveSkills: effectiveSkills(extracted, corrected),
  };
}

export function effectiveSkills(extracted, corrected) {
  if (corrected && Array.isArray(corrected.skills)) return canonicalList(corrected.skills);
  return (extracted?.skills || []).map((s) => s.name);
}

// Latest analysed resume for a student (or a specific one).
export async function latestAnalysis(studentId, resumeId = null) {
  const row = await one(
    `SELECT ra.*, r.student_id FROM resume_analyses ra JOIN resumes r ON r.id = ra.resume_id
     WHERE r.student_id = ? AND ra.status = 'ok' ${resumeId ? "AND r.id = ?" : ""} ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
    resumeId ? [studentId, resumeId] : [studentId],
  );
  return row ? { row, ...unpackAnalysis(row) } : null;
}
export { query };
