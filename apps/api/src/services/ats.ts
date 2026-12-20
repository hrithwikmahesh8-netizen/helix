// Transparent, rule-based ATS compatibility estimator.
// Four configurable components (see config/atsRubric.js). NOT machine learning; NOT validated against real ATS software.
import { ATS_RUBRIC } from "../config/atsRubric.js";
import { ROLE_PROFILES, canonicalList } from "./skills.js";

const ACTION_VERBS = [
  "developed",
  "built",
  "designed",
  "implemented",
  "created",
  "led",
  "managed",
  "improved",
  "optimized",
  "optimised",
  "reduced",
  "increased",
  "automated",
  "deployed",
  "integrated",
  "analyzed",
  "analysed",
  "engineered",
  "architected",
  "launched",
  "collaborated",
  "coordinated",
  "delivered",
  "trained",
  "tested",
  "debugged",
  "migrated",
  "configured",
  "organized",
  "organised",
  "presented",
  "achieved",
  "established",
  "maintained",
  "researched",
  "published",
  "won",
];
const BULLET_RE = /^\s*[•\-–*▪◦·●■➢✓]\s+\S/;

const pct = (x) => Math.max(0, Math.min(100, x));
const r1 = (x) => Math.round(x * 10) / 10;

function lc(arr) {
  return new Set(arr.map((s) => s.toLowerCase()));
}

export function computeAts({ text, parsed, skillNames, job = null, rubric = ATS_RUBRIC }: any) {
  const issues: any[] = [];
  const recs: string[] = [];
  const add = (severity, component, message) => issues.push({ severity, component, message });
  const W = rubric.weights;
  const T = rubric.targets;
  const have = lc(skillNames);
  const lines = text.split("\n");
  const present = parsed.sections.present;
  const sec = parsed._sectionText || {};

  // ---------- 1. Keyword coverage ----------
  let kw;
  const kwDetail: string[] = [];
  const verbsFound = ACTION_VERBS.filter((v) => new RegExp(`\\b${v}\\b`, "i").test(text));
  const bodyLines = lines.filter(
    (l) => BULLET_RE.test(l) || (l.length > 40 && /^[A-Z]/.test(l.trim())),
  );
  const quantified = bodyLines.filter(
    (l) => /\d+\s?%|\b\d{2,}\b|\b\d+\+|\b\d+x\b/i.test(l) && !/^(19|20)\d{2}$/.test(l.trim()),
  ).length;
  let missingJobSkills: string[] = [];
  if (job) {
    const req = canonicalList(job.requiredSkills || []);
    const matched = req.filter((s) => have.has(s.toLowerCase()));
    missingJobSkills = req.filter((s) => !have.has(s.toLowerCase()));
    kw = req.length ? (matched.length / req.length) * 100 : 50;
    kwDetail.push(
      `${matched.length} of ${req.length} keywords from "${job.title}" found in your resume`,
    );
    if (missingJobSkills.length)
      kwDetail.push(`Missing: ${missingJobSkills.slice(0, 8).join(", ")}`);
  } else {
    const a = Math.min(1, skillNames.length / T.distinctSkills) * 60;
    const b = Math.min(1, verbsFound.length / T.distinctActionVerbs) * 20;
    const c = Math.min(1, quantified / T.quantifiedBullets) * 20;
    kw = a + b + c;
    kwDetail.push(
      `${skillNames.length} recognised skills (target ${T.distinctSkills}) → ${r1(a)}/60`,
    );
    kwDetail.push(
      `${verbsFound.length} distinct action verbs (target ${T.distinctActionVerbs}) → ${r1(b)}/20`,
    );
    kwDetail.push(
      `${quantified} lines with numbers/metrics (target ${T.quantifiedBullets}) → ${r1(c)}/20`,
    );
    if (skillNames.length < T.distinctSkills)
      recs.push(
        `Only ${skillNames.length} recognised skills were found. List the tools and technologies you actually used (aim for about ${T.distinctSkills}) in a dedicated Skills section.`,
      );
    if (verbsFound.length < T.distinctActionVerbs)
      recs.push(
        `Start more bullet points with strong action verbs (you used ${verbsFound.length}: ${verbsFound.slice(0, 4).join(", ") || "none"}). Try "Built", "Designed", "Optimized", "Automated".`,
      );
    if (quantified < T.quantifiedBullets)
      recs.push(
        `Only ${quantified} line(s) contain numbers. Add measurable results to project/experience bullets, e.g. "reduced page load time by 30%" or "served 200+ users" — only if they are true.`,
      );
  }

  // ---------- 2. Required sections ----------
  const secChecks: [string, boolean, number, string][] = [
    [
      "Email address",
      present.contactEmail,
      3,
      "Add a professional email address at the top of the resume.",
    ],
    [
      "Phone number",
      present.contactPhone,
      2,
      "Add a phone number in the header so recruiters can reach you.",
    ],
    [
      "Education section",
      present.education,
      4,
      'Add an "Education" section with degree, institution, graduation year and CGPA.',
    ],
    [
      "Skills section",
      present.skills,
      4,
      'Add a clearly labelled "Skills" section — ATS parsers look for this heading.',
    ],
    [
      "Experience / Projects section",
      present.experience || present.projects,
      4,
      'Add a "Projects" (or "Experience"/"Internships") section describing what you built and the outcome.',
    ],
  ];
  let secPts = 0;
  const secDetail: string[] = [];
  for (const [label, okv, pts, rec] of secChecks) {
    if (okv) secPts += pts;
    else {
      recs.push(rec);
      add(pts >= 4 ? "high" : "medium", "sections", `Missing: ${label}`);
    }
    secDetail.push(`${okv ? "✓" : "✗"} ${label} (${okv ? pts : 0}/${pts})`);
  }
  const extras = [present.summary, present.certifications, present.achievements].filter(
    Boolean,
  ).length;
  const extraPts = extras >= 2 ? 3 : extras === 1 ? 2 : 0;
  secPts += extraPts;
  secDetail.push(
    `${extras ? "✓" : "✗"} Optional extras: summary / certifications / achievements (${extraPts}/3)`,
  );
  if (!extras)
    recs.push(
      "Consider adding a 2–3 line professional summary or a Certifications section to strengthen the top of your resume.",
    );
  const sectionsScore = (secPts / 20) * 100;

  // ---------- 3. Job-relevant skills ----------
  let skillsScore;
  const skDetail: string[] = [];
  let closestRole: string | null = null;
  let missingRoleSkills: string[] = [];
  if (job) {
    const req = canonicalList(job.requiredSkills || []);
    const matched = req.filter((s) => have.has(s.toLowerCase()));
    skillsScore = req.length ? (matched.length / req.length) * 100 : 50;
    skDetail.push(`Matches ${matched.length}/${req.length} required skills for this job`);
  } else {
    let best: any = null;
    for (const p of ROLE_PROFILES) {
      const matched = p.core.filter((s) => have.has(s.toLowerCase()));
      const cov = matched.length / p.core.length;
      if (!best || cov > best.cov) best = { p, cov, matched };
    }
    closestRole = best.p.role;
    missingRoleSkills = best.p.core.filter((s) => !have.has(s.toLowerCase()));
    skillsScore = Math.min(1, best.cov / 0.7) * 100;
    skDetail.push(
      `Closest role profile: ${best.p.role} (${best.matched.length}/${best.p.core.length} core skills; 70% coverage = full marks)`,
    );
    if (best.matched.length) skDetail.push(`Matched: ${best.matched.join(", ")}`);
    if (missingRoleSkills.length && best.cov < 0.7)
      recs.push(
        `For a ${best.p.role} profile, commonly expected skills missing from your resume: ${missingRoleSkills.slice(0, 5).join(", ")}. Add them only if you have genuine experience, otherwise consider learning them.`,
      );
  }

  // ---------- 4. Readability & structure ----------
  const words = parsed.stats.words;
  const glyphBullets = lines.filter((l) => BULLET_RE.test(l)).length;
  const entryBullets = [...(parsed.projects || []), ...(parsed.experience || [])].reduce(
    (n, e) => n + e.bullets.length,
    0,
  );
  const bullets = Math.max(glyphBullets, parsed.stats.listItems || 0, entryBullets);
  const headingCount = [
    "education",
    "skills",
    "experience",
    "projects",
    "certifications",
    "summary",
    "achievements",
  ].filter((k) => present[k]).length;
  const wideGaps = lines.filter((l) => /\S\s{4,}\S/.test(l) || /\t/.test(l)).length;
  const glyphs = (text.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || []).length;
  const firstPerson = lines.filter((l) => /^\s*(I|My|I'm|I am)\b/.test(l)).length;
  const rd: string[] = [];
  const [lo, hi] = T.idealWordRange;
  const pLen =
    words >= lo && words <= hi
      ? 5
      : (words >= 150 && words < lo) || (words > hi && words <= T.maxWordsHard)
        ? 3
        : 1;
  rd.push(`Length: ${words} words (ideal ${lo}–${hi}) → ${pLen}/5`);
  if (words < lo) {
    recs.push(
      `Your resume is short (${words} words). Expand project/experience bullets with what you did, which tools you used and the result.`,
    );
    add("medium", "readability", "Resume is very short");
  }
  if (words > hi) {
    recs.push(
      `Your resume is long (${words} words). Trim older or less relevant content so it stays focused (ideally 1–2 pages).`,
    );
    add("medium", "readability", "Resume is too long");
  }
  const pg = parsed.stats.pages;
  const pPages = pg <= 2 ? 2 : pg === 3 ? 1 : 0;
  rd.push(`Pages: ${pg} → ${pPages}/2`);
  if (pg > 2) recs.push(`The resume runs to ${pg} pages. Freshers should aim for 1–2 pages.`);
  const pBul = bullets >= 8 ? 4 : bullets >= 3 ? 2.5 : bullets >= 1 ? 1 : 0;
  rd.push(`Bullet points: ${bullets} → ${pBul}/4`);
  if (bullets < 8) {
    recs.push(
      `Only ${bullets} bullet point(s) detected. Use short bullets (one achievement per line) for projects and experience — they parse and skim better than paragraphs.`,
    );
  }
  const pHead = headingCount >= 4 ? 3 : headingCount === 3 ? 2 : headingCount === 2 ? 1 : 0;
  rd.push(`Standard section headings recognised: ${headingCount} → ${pHead}/3`);
  if (headingCount < 4)
    recs.push(
      "Use standard headings (Education, Skills, Projects, Experience, Certifications) so ATS software can find each section.",
    );
  let pFmt = 3;
  if ((parsed.stats.tables || 0) > 0) {
    pFmt -= 1.5;
    add(
      "high",
      "readability",
      `${parsed.stats.tables} table(s) found — many ATS parsers read table cells out of order`,
    );
    recs.push(
      "Your document uses tables. Replace them with simple single-column text; tables are a common cause of ATS parsing errors.",
    );
  }
  if (wideGaps > 6) {
    pFmt -= 1.5;
    add(
      "high",
      "readability",
      `${wideGaps} lines contain wide gaps/tabs — typical of tables or multi-column layouts that many ATS parsers read out of order`,
    );
    recs.push(
      "Layout looks multi-column or table-based. Switch to a single-column layout; text in columns/tables is often read in the wrong order by ATS parsers.",
    );
  }
  if (glyphs > 3) {
    pFmt -= 1;
    add("medium", "readability", `${glyphs} emoji/icon glyphs found`);
    recs.push('Remove emoji/icon glyphs; use plain text labels (e.g. "Email:", "Phone:").');
  }
  pFmt = Math.max(0, pFmt);
  rd.push(`Formatting hazards (columns/tables/icons) → ${pFmt}/3`);
  const pPron = firstPerson <= 1 ? 1 : 0;
  rd.push(`First-person phrasing lines: ${firstPerson} → ${pPron}/1`);
  if (firstPerson > 1)
    recs.push(
      'Avoid starting lines with "I" or "My"; write bullets in implied first person ("Built…", "Led…").',
    );
  const links = (parsed.details.linkedin ? 1 : 0) + (parsed.details.github ? 1 : 0);
  const pLink = links === 2 ? 2 : links === 1 ? 1.5 : 0;
  rd.push(`Professional links (LinkedIn/GitHub): ${links} → ${pLink}/2`);
  if (!parsed.details.github)
    recs.push(
      "Add your GitHub profile link — important for software roles and a good place to show real project work.",
    );
  if (!parsed.details.linkedin) recs.push("Add your LinkedIn profile URL.");
  const readScore = ((pLen + pPages + pBul + pHead + pFmt + pPron + pLink) / 20) * 100;

  if (!education(parsed).hasCgpa && present.education)
    recs.push(
      "Include your CGPA/percentage in the Education section — many campus recruiters filter on it.",
    );

  const components = [
    {
      key: "keywords",
      label: "Keyword coverage",
      weight: W.keywords,
      score: r1(pct(kw)),
      details: kwDetail,
    },
    {
      key: "sections",
      label: "Required sections",
      weight: W.sections,
      score: r1(pct(sectionsScore)),
      details: secDetail,
    },
    {
      key: "skills",
      label: "Job-relevant skills",
      weight: W.skills,
      score: r1(pct(skillsScore)),
      details: skDetail,
    },
    {
      key: "readability",
      label: "Readability & structure",
      weight: W.readability,
      score: r1(pct(readScore)),
      details: rd,
    },
  ].map((c) => ({ ...c, points: r1((c.score * c.weight) / 100) }));

  const total = r1(components.reduce((s, c) => s + c.points, 0));
  const rating =
    total >= 80 ? "Strong" : total >= 65 ? "Good" : total >= 50 ? "Fair" : "Needs work";

  return {
    score: total,
    rating,
    components,
    issues,
    recommendations: [...new Set(recs)],
    context: {
      mode: job ? "job-tailored" : "general",
      jobTitle: job?.title || null,
      closestRole,
      missingJobSkills,
      missingRoleSkills,
    },
    disclaimer: rubric.disclaimer,
  };
}

function education(parsed: any) {
  return { hasCgpa: parsed.education.some((e) => e.cgpa || e.percentage) };
}
