// Resume text extraction + rule-based structure/entity extraction.
// Techniques: PDF/DOCX text extraction, heading detection, regular expressions, dictionary-based skill matching.
// No machine learning is used here. Everything uncertain is flagged so the student can review it.
import fs from "node:fs/promises";
import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { extractSkills } from "./skills.js";
import { ocrPdfBuffer } from "./ocr.js";

export const MIN_TEXT_CHARS = 120; // below this we assume a scanned/image-only document

export async function extractText(filePath: string, mime: string) {
  const buf = await fs.readFile(filePath);
  if (mime === "application/pdf") {
    const data = await pdfParse(buf);
    let text = normalise(data.text || "");
    const pages = data.numpages || 1;
    // Scanned/image-only PDFs have little or no embedded text; try OCR before giving up.
    if (text.length < MIN_TEXT_CHARS) {
      const ocrText = await ocrPdfBuffer(buf);
      if (ocrText) text = normalise(ocrText);
    }
    return { text, pages, tables: 0, listItems: 0 };
  }
  // Convert to HTML (not raw text) so bullet lists and tables are preserved/detectable.
  const { value: html } = await mammoth.convertToHtml({ buffer: buf });
  const tables = (html.match(/<table/gi) || []).length;
  const listItems = (html.match(/<li[\s>]/gi) || []).length;
  const plain = html
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|h[1-6]|tr|div|ul|ol|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "     ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&");
  const text = normalise(plain);
  const approxPages = Math.max(1, Math.ceil(text.split(/\s+/).length / 500));
  return { text, pages: approxPages, tables, listItems };
}

function normalise(t) {
  return t
    .replace(/\b(cgpa|gpa)\s*[:\-]?\s*\n\s*/gi, "$1: ")
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const HEADINGS = {
  summary: /^(professional\s+)?(summary|profile|objective|career objective|about me)$/i,
  education: /^(education|academic(s| background| qualifications?)?|educational qualifications?)$/i,
  skills:
    /^(technical\s+)?(skills|skill set|core competencies|technologies|key skills|technical proficiency)( & tools)?$/i,
  experience:
    /^(work\s+|professional\s+)?(experience|employment( history)?|internships?|work history)$/i,
  projects: /^(academic\s+|personal\s+|key\s+)?projects?$/i,
  certifications:
    /^(certifications?|certificates?|licenses?( & certifications?)?|courses?|training)$/i,
  achievements:
    /^(achievements?|awards?|honou?rs|accomplishments|extracurricular(s| activities)?|positions of responsibility)$/i,
};

export function splitSections(text: string) {
  const lines = text.split("\n");
  const sections: Record<string, string[]> = {};
  let current = "_header";
  const order: string[] = [];
  sections[current] = [];
  for (const raw of lines) {
    const line = raw.trim();
    const bare = line
      .replace(/[:：\-–—_|•·*#]+$/g, "")
      .replace(/^[#*\-–—•·\s]+/, "")
      .trim();
    let matched: string | null = null;
    if (bare && bare.length <= 40) {
      for (const [key, re] of Object.entries(HEADINGS))
        if (re.test(bare)) {
          matched = key;
          break;
        }
    }
    if (matched) {
      current = matched;
      if (!sections[current]) {
        sections[current] = [];
        order.push(current);
      }
      continue;
    }
    sections[current].push(raw);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sections)) out[k] = v.join("\n").trim();
  return { sections: out, order };
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_CANDIDATE_RE = /\+?\d[\d\s\-().]{8,17}\d/g;
function findPhone(text: string): string | null {
  for (const m of text.matchAll(PHONE_CANDIDATE_RE)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) continue;
    if (/\b(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}\b/.test(m[0])) continue; // a year range, not a phone number
    return m[0].trim();
  }
  return null;
}
const LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[A-Za-z0-9\-_/%.]+/i;
const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9\-_.]+/i;
const DEGREE_RE =
  /\b(B\.?\s?Tech|B\.?\s?E\.?|M\.?\s?Tech|B\.?\s?Sc|M\.?\s?Sc|BCA|MCA|MBA|B\.?\s?Com|Bachelor(?:'s)?(?: of [A-Za-z ]+)?|Master(?:'s)?(?: of [A-Za-z ]+)?|Diploma|Ph\.?D|Higher Secondary|Senior Secondary|Class (?:X|XII|10|12)|HSC|SSLC|CBSE|ICSE)\b/i;
const CGPA_RE =
  /(?:cgpa|gpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*\/\s*(10|4))?|(\d{1,2}(?:\.\d{1,2})?)\s*\/\s*(10|4)\b/i;
const PERCENT_RE = /(\d{2}(?:\.\d{1,2})?)\s*%/;
const YEAR_RE = /\b(19|20)\d{2}\b/g;

function guessName(headerText) {
  const lines = headerText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);
  for (const l of lines) {
    if (EMAIL_RE.test(l) || /\d/.test(l) || /https?:|www\.|linkedin|github/i.test(l)) continue;
    const words = l
      .replace(/[^A-Za-z.\s'-]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    if (words.length >= 2 && words.length <= 4 && words.every((w) => w.length <= 20))
      return l.replace(/\s{2,}/g, " ");
  }
  return null;
}

function parseEducation(sectionText: any) {
  if (!sectionText) return [];
  const items: any[] = [];
  const lines = sectionText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  for (const l of lines) {
    if (!DEGREE_RE.test(l) && !/(university|college|institute|school)/i.test(l)) continue;
    const years = (l.match(YEAR_RE) || []).length ? l.match(/\b(?:19|20)\d{2}\b/g) : [];
    const cg = l.match(CGPA_RE);
    const cgpa = cg ? Number(cg[1] || cg[3]) : null;
    const scale = cg ? Number(cg[2] || cg[4] || (cgpa && cgpa <= 10 ? 10 : 0)) : null;
    items.push({
      text: l.slice(0, 200),
      degree: (l.match(DEGREE_RE) || [null])[0],
      years: years || [],
      cgpa: cgpa && cgpa <= 10 ? cgpa : null,
      cgpaScale: scale || null,
      percentage: (l.match(PERCENT_RE) || [null, null])[1] ? Number(l.match(PERCENT_RE)[1]) : null,
    });
  }
  return items.slice(0, 8);
}

const VERB_START =
  /^(built|developed|designed|implemented|created|led|managed|improved|optimi[sz]ed|reduced|increased|automated|deployed|integrated|analy[sz]ed|engineered|launched|collaborated|coordinated|delivered|trained|tested|debugged|migrated|configured|organi[sz]ed|presented|achieved|maintained|researched|published|wrote|used|exposed|handled|worked|performed|assisted|supported|utili[sz]ed|cleaned|applied|conducted)\b/i;
function entries(sectionText: any) {
  if (!sectionText) return [];
  // An entry starts with a short "title" line; bullets (explicit glyph, action-verb start, or long sentence) belong to the previous entry.
  // The verb/length heuristics matter because many PDFs lose their bullet glyphs during text extraction.
  const out: any[] = [];
  for (const raw of sectionText.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const explicit = /^[•\-–*▪◦·●]\s*/.test(l);
    const body = l.replace(/^[•\-–*▪◦·●]\s*/, "");
    const looksLikeBullet =
      explicit ||
      VERB_START.test(body) ||
      body.length > 90 ||
      /[.;]$/.test(body) ||
      /^[a-z]/.test(body);
    if (looksLikeBullet && out.length) out[out.length - 1].bullets.push(body.slice(0, 300));
    else if (looksLikeBullet) out.push({ title: body.slice(0, 160), bullets: [] });
    else out.push({ title: body.slice(0, 160), bullets: [] });
  }
  return out.slice(0, 12);
}

export function parseResume(text: string, pages = 1, extra: any = {}) {
  const { sections, order } = splitSections(text);
  const header = sections._header || "";
  const topBlock = text.split("\n").slice(0, 12).join("\n");

  const email = (topBlock.match(EMAIL_RE) || text.match(EMAIL_RE) || [null])[0];
  const phone = findPhone(topBlock) || findPhone(text);
  const linkedin = (text.match(LINKEDIN_RE) || [null])[0];
  const github = (text.match(GITHUB_RE) || [null])[0];
  const name = guessName(header || topBlock);

  const skillsSection = sections.skills || "";
  const skillHits = extractSkills(
    text,
    skillsSection ||
      text
        .split("\n")
        .filter((l) => (l.match(/,/g) || []).length >= 3)
        .join("\n"),
  );

  const education = parseEducation(sections.education);
  const projects = entries(sections.projects);
  const experience = entries(sections.experience);
  const certifications = (sections.certifications || "")
    .split("\n")
    .map((l) => l.replace(/^[•\-–*▪◦·●]\s*/, "").trim())
    .filter((l) => l.length > 3)
    .slice(0, 15);

  const words = (text.match(/\b[\w'+#.-]+\b/g) || []).length;
  const present: Record<string, boolean> = {
    contactEmail: !!email,
    contactPhone: !!phone,
    summary: !!sections.summary,
    education: !!sections.education,
    skills: !!sections.skills,
    experience: !!sections.experience,
    projects: !!sections.projects,
    certifications: !!sections.certifications,
    achievements: !!sections.achievements,
  };

  // Fields the student must double-check (heuristics can be wrong).
  const uncertain: string[] = [];
  if (!name) uncertain.push("name");
  else uncertain.push("name (guessed from the first lines — please confirm)");
  if (!email) uncertain.push("email");
  if (!phone) uncertain.push("phone");
  if (education.length === 0) uncertain.push("education");
  if (!education.some((e) => e.cgpa)) uncertain.push("CGPA (not detected)");

  return {
    details: { name, email, phone, linkedin, github },
    sections: {
      order,
      present,
      charCounts: Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, v.length])),
    },
    skills: skillHits, // [{name, category, count}]
    education,
    projects,
    experience,
    certifications,
    stats: {
      words,
      pages,
      lines: text.split("\n").length,
      tables: extra.tables || 0,
      listItems: extra.listItems || 0,
    },
    uncertain,
    _sectionText: sections, // used by ATS scorer; stripped before storing
  };
}
