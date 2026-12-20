// Seeds clearly-labelled FICTIONAL demo data. Never run against a production database.
//   npm run db:seed          (after npm run db:init)
//   npm run db:reset         (drops and recreates the database, then seeds)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { config } from "../config/index.js";
import { pool, query, one } from "./pool.js";
import { initDb } from "./init.js";
import { toJson } from "../utils/helpers.js";
import { uploadRoot } from "../middleware/upload.js";
import { analyseFile, packAnalysis } from "../services/resumeService.js";
import { canonicalList } from "../services/skills.js";
import { jobSkillsFromText, computeMatch } from "../services/matcher.js";
import { loadStudentContext } from "../services/studentContext.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES = path.resolve(here, "../../samples/resumes");
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const dayOffset = (n, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString().slice(0, 19).replace("T", " ");
};
const dateOffset = (n) => dayOffset(n).slice(0, 10);

export async function seed({ log = console.log } = {}) {
  const existing = await one("SELECT COUNT(*) AS n FROM users");
  if (existing.n > 0) {
    log('Database already contains users — skipping seed. Use "npm run db:reset" to start over.');
    return false;
  }
  const hash = await bcrypt.hash(config.seedPassword, 10);
  const mkUser = async (name, email, role, status = "active", phone = null) =>
    (
      await query(
        "INSERT INTO users (email, password_hash, name, phone, role, status) VALUES (?,?,?,?,?,?)",
        [email, hash, name, phone, role, status],
      )
    ).insertId;

  // ---- staff ----
  const adminId = await mkUser("Demo Admin", "admin@demo.edu", "admin");
  const placementId = await mkUser("Demo Placement Officer", "placement@demo.edu", "placement");

  // ---- companies / HR ----
  const companies: Record<string, any> = {};
  const mkCompany = async (key, hrName, email, c, status) => {
    const hr = await mkUser(
      hrName,
      email,
      "hr",
      status === "approved" ? "active" : status === "pending" ? "pending" : "rejected",
    );
    const r = await query(
      "INSERT INTO companies (hr_user_id, name, industry, website, location, contact_email, description, verification_status, verified_by, verified_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      [
        hr,
        c.name,
        c.industry,
        c.website,
        c.location,
        c.contact,
        c.description,
        status,
        status === "pending" ? null : adminId,
        status === "pending" ? null : new Date(),
      ],
    );
    companies[key] = { id: r.insertId, hr };
  };
  await mkCompany(
    "nova",
    "Nisha Varma (DEMO HR)",
    "hr.nova@demo.edu",
    {
      name: "Nova Systems (Demo)",
      industry: "Software Services",
      website: "https://nova.example.com",
      location: "Kochi",
      contact: "careers@nova.example.com",
      description: "Fictional product engineering company used for demonstration.",
    },
    "approved",
  );
  await mkCompany(
    "orbit",
    "Omar Bhatt (DEMO HR)",
    "hr.orbit@demo.edu",
    {
      name: "Orbit Analytics (Demo)",
      industry: "Data & AI",
      website: "https://orbit.example.com",
      location: "Bengaluru",
      contact: "hiring@orbit.example.com",
      description: "Fictional analytics and machine learning consultancy.",
    },
    "approved",
  );
  await mkCompany(
    "zenith",
    "Zara Khan (DEMO HR)",
    "hr.zenith@demo.edu",
    {
      name: "Zenith Robotics (Demo)",
      industry: "Robotics & IoT",
      website: "https://zenith.example.com",
      location: "Thiruvananthapuram",
      contact: "jobs@zenith.example.com",
      description: "Fictional robotics and embedded systems startup.",
    },
    "approved",
  );
  await mkCompany(
    "pending",
    "Pavan Rao (DEMO HR)",
    "hr.pending@demo.edu",
    {
      name: "PendingCo Labs (Demo)",
      industry: "Fintech",
      website: "https://pendingco.example.com",
      location: "Chennai",
      contact: "hr@pendingco.example.com",
      description: "Fictional company awaiting admin approval — use it to try the approval flow.",
    },
    "pending",
  );

  // ---- students ----
  const S: Record<string, any> = {};
  const mkStudent = async (key, name, email, p, resumeFile: string | null = null) => {
    const id = await mkUser(name, email, "student", "active", p.phone || null);
    await query(
      `INSERT INTO student_profiles (user_id, roll_no, department, degree, cgpa, graduation_year, headline, location, github_url, skills_json, education_json, projects_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        p.roll,
        p.dept,
        p.degree || "B.Tech",
        p.cgpa,
        p.year,
        p.headline || null,
        p.location || null,
        p.github || null,
        toJson(canonicalList(p.skills || [])),
        toJson([
          {
            institution: "Demo Institute of Technology",
            degree: `${p.degree || "B.Tech"} ${p.dept}`,
            year: String(p.year),
            score: `CGPA ${p.cgpa}`,
          },
        ]),
        toJson(p.projects || []),
      ],
    );
    S[key] = { id, file: resumeFile };
  };
  await mkStudent(
    "aarav",
    "Aarav Menon",
    "aarav@demo.edu",
    {
      roll: "CS2201",
      dept: "Computer Science",
      cgpa: 8.4,
      year: 2026,
      headline: "Full-stack developer",
      skills: ["React", "Node.js", "MySQL", "JavaScript", "Git", "REST API"],
      projects: [
        { title: "Campus Event Manager", description: "React + Express + MySQL event portal" },
      ],
      location: "Kochi",
    },
    "aarav_menon.docx",
  );
  await mkStudent(
    "diya",
    "Diya Nair",
    "diya@demo.edu",
    {
      roll: "CS2202",
      dept: "Computer Science",
      cgpa: 9.1,
      year: 2026,
      headline: "ML / NLP enthusiast",
      skills: ["Python", "Machine Learning", "NLP", "TensorFlow", "scikit-learn"],
      projects: [
        { title: "Resume Screening Engine", description: "TF-IDF cosine similarity ranking" },
      ],
    },
    "diya_nair.docx",
  );
  await mkStudent(
    "rohan",
    "Rohan Das",
    "rohan@demo.edu",
    {
      roll: "EC2203",
      dept: "Electronics",
      cgpa: 7.2,
      year: 2026,
      headline: "Embedded & robotics",
      skills: ["C", "C++", "Arduino", "Raspberry Pi", "ESP32", "IoT"],
    },
    "rohan_das.docx",
  );
  await mkStudent(
    "meera",
    "Meera Pillai",
    "meera@demo.edu",
    { roll: "CS2104", dept: "Computer Science", cgpa: 6.4, year: 2025, headline: "", skills: [] },
    "meera_pillai.docx",
  );
  await mkStudent(
    "karthik",
    "Karthik Iyer",
    "karthik@demo.edu",
    {
      roll: "IT2205",
      dept: "Information Technology",
      cgpa: 7.8,
      year: 2026,
      headline: "Java backend developer",
      skills: ["Java", "Spring Boot", "MySQL", "REST API", "Docker"],
    },
    "karthik_iyer.docx",
  );
  await mkStudent(
    "sneha",
    "Sneha Thomas",
    "sneha@demo.edu",
    {
      roll: "CS2206",
      dept: "Computer Science",
      cgpa: 8.0,
      year: 2026,
      headline: "Aspiring data analyst",
      skills: ["Python", "SQL", "Power BI", "Excel", "Pandas"],
    },
    "sneha_thomas.docx",
  );
  // previous batch (already placed) + students without resumes, so the statistics have real structure
  await mkStudent("p1", "Anil Kumar (2025 batch)", "anil@demo.edu", {
    roll: "CS2101",
    dept: "Computer Science",
    cgpa: 8.1,
    year: 2025,
    skills: ["Java", "SQL"],
  });
  await mkStudent("p2", "Bindu Joseph (2025 batch)", "bindu@demo.edu", {
    roll: "IT2102",
    dept: "Information Technology",
    cgpa: 7.9,
    year: 2025,
    skills: ["Python", "SQL"],
  });
  await mkStudent("p3", "Chitra Rajan (2025 batch)", "chitra@demo.edu", {
    roll: "EC2103",
    dept: "Electronics",
    cgpa: 7.5,
    year: 2025,
    skills: ["C", "Embedded Systems"],
  });
  await mkStudent("n1", "Dev Patel", "dev@demo.edu", {
    roll: "CS2207",
    dept: "Computer Science",
    cgpa: 7.0,
    year: 2026,
    skills: ["HTML", "CSS", "JavaScript"],
  });

  // ---- resumes: real files through the real analysis pipeline ----
  for (const s of Object.values(S)) {
    if (!s.file) continue;
    const stored = `${crypto.randomUUID()}.docx`;
    const dest = path.join(uploadRoot, stored);
    fs.copyFileSync(path.join(SAMPLES, s.file), dest);
    const r = await query(
      "INSERT INTO resumes (student_id, original_name, stored_name, mime_type, size_bytes) VALUES (?,?,?,?,?)",
      [s.id, s.file, stored, DOCX, fs.statSync(dest).size],
    );
    const a = await analyseFile({ filePath: dest, mime: DOCX });
    if (a.status !== "ok") throw new Error(`Seed resume ${s.file} failed to analyse: ${a.message}`);
    const p = packAnalysis(a);
    await query(
      "INSERT INTO resume_analyses (resume_id, status, extracted_text, extracted_json, ats_score, breakdown_json, issues_json, recommendations_json) VALUES (?,?,?,?,?,?,?,?)",
      [
        r.insertId,
        "ok",
        a.text,
        p.extracted_json,
        p.ats_score,
        p.breakdown_json,
        p.issues_json,
        p.recommendations_json,
      ],
    );
    s.resumeId = r.insertId;
  }

  // ---- drives & fairs ----
  const drive1 = (
    await query(
      "INSERT INTO placement_drives (title, description, venue, drive_date, min_cgpa, eligible_departments, eligible_years, status, created_by) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        "Campus Drive – Nova Systems (Demo)",
        "On-campus recruitment drive: aptitude test, technical interview and HR round.",
        "Main Auditorium",
        dayOffset(12, 9),
        7.0,
        toJson(["Computer Science", "Information Technology"]),
        toJson([2026]),
        "upcoming",
        placementId,
      ],
    )
  ).insertId;
  const drive2 = (
    await query(
      "INSERT INTO placement_drives (title, description, venue, drive_date, min_cgpa, eligible_departments, eligible_years, status, created_by) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        "Pool Drive 2025 – Previous Batch (Demo)",
        "Completed drive for the 2025 batch.",
        "Seminar Hall B",
        dayOffset(-120, 9),
        6.5,
        toJson([]),
        toJson([2025]),
        "completed",
        placementId,
      ],
    )
  ).insertId;
  await query("INSERT INTO drive_companies (drive_id, company_id) VALUES (?,?),(?,?),(?,?)", [
    drive1,
    companies.nova.id,
    drive2,
    companies.nova.id,
    drive2,
    companies.orbit.id,
  ]);
  const fair1 = (
    await query(
      "INSERT INTO job_fairs (title, description, venue, fair_date, status, created_by) VALUES (?,?,?,?,?,?)",
      [
        "Annual Job Fair 2026 (Demo)",
        "Meet recruiters from partner companies. Bring printed resumes.",
        "College Sports Complex",
        dayOffset(25, 9),
        "upcoming",
        placementId,
      ],
    )
  ).insertId;
  const fair2 = (
    await query(
      "INSERT INTO job_fairs (title, description, venue, fair_date, status, created_by) VALUES (?,?,?,?,?,?)",
      [
        "Mini Job Fair (Demo)",
        "Completed fair from last semester.",
        "Block C Atrium",
        dayOffset(-90, 9),
        "completed",
        placementId,
      ],
    )
  ).insertId;
  await query(
    "INSERT INTO job_fair_companies (fair_id, company_id) VALUES (?,?),(?,?),(?,?),(?,?)",
    [
      fair1,
      companies.nova.id,
      fair1,
      companies.orbit.id,
      fair1,
      companies.zenith.id,
      fair2,
      companies.orbit.id,
    ],
  );
  await query(
    "INSERT INTO drive_registrations (drive_id, student_id, attended, result) VALUES (?,?,?,?),(?,?,?,?),(?,?,?,?),(?,?,?,?)",
    [
      drive1,
      S.aarav.id,
      null,
      "pending",
      drive1,
      S.karthik.id,
      null,
      "pending",
      drive2,
      S.p1.id,
      1,
      "selected",
      drive2,
      S.p2.id,
      1,
      "selected",
    ],
  );
  await query(
    "INSERT INTO job_fair_registrations (fair_id, student_id, attended) VALUES (?,?,?),(?,?,?),(?,?,?),(?,?,?)",
    [fair1, S.diya.id, null, fair1, S.rohan.id, null, fair2, S.p3.id, 1, fair2, S.p1.id, 1],
  );

  // ---- jobs ----
  const J: Record<string, any> = {};
  const mkJob = async (key, co, j) => {
    const r = await query(
      `INSERT INTO jobs (company_id, posted_by, drive_id, title, description, job_type, location, salary_min, salary_max, min_cgpa, eligible_degrees, eligible_years, application_requirements, deadline, status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        companies[co].id,
        companies[co].hr,
        j.drive || null,
        j.title,
        j.description,
        j.type || "job",
        j.location,
        j.min || null,
        j.max || null,
        j.cgpa ?? null,
        toJson(j.degrees || []),
        toJson(j.years || []),
        j.req || null,
        j.deadline,
        j.status || "open",
      ],
    );
    const explicit = canonicalList(j.skills);
    const seen = new Set();
    for (const s of explicit) {
      seen.add(s.toLowerCase());
      await query("INSERT INTO job_required_skills (job_id, skill, source) VALUES (?,?,?)", [
        r.insertId,
        s,
        "explicit",
      ]);
    }
    for (const s of jobSkillsFromText(j.title, j.description))
      if (!seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        await query("INSERT INTO job_required_skills (job_id, skill, source) VALUES (?,?,?)", [
          r.insertId,
          s,
          "extracted",
        ]);
      }
    J[key] = {
      id: r.insertId,
      companyId: companies[co].id,
      ...j,
      requiredSkills: [...seen].map((x) => x),
    };
  };
  await mkJob("fullstack", "nova", {
    title: "Full Stack Developer",
    description:
      "Build and maintain web applications using React on the frontend and Node.js with Express and MySQL on the backend. You will design REST APIs, write unit tests, and work in an Agile team using Git.",
    location: "Kochi",
    min: 450000,
    max: 700000,
    cgpa: 7.0,
    degrees: ["B.Tech", "MCA"],
    years: [2026],
    deadline: dateOffset(20),
    skills: ["React", "Node.js", "MySQL", "REST API", "Git"],
    drive: drive1,
    req: "Resume + GitHub link",
  });
  await mkJob("javaintern", "nova", {
    title: "Java Backend Intern",
    description:
      "Six-month internship working on Spring Boot microservices with Java, MySQL and Docker. Learn code reviews, CI/CD and testing with JUnit.",
    type: "internship",
    location: "Kochi (Hybrid)",
    min: 15000,
    max: 25000,
    cgpa: 6.5,
    degrees: ["B.Tech"],
    years: [2026, 2027],
    deadline: dateOffset(15),
    skills: ["Java", "Spring Boot", "SQL"],
    drive: drive1,
  });
  await mkJob("analyst", "orbit", {
    title: "Data Analyst",
    description:
      "Analyse business data with SQL and Python (Pandas), build dashboards in Power BI or Tableau, and present insights to stakeholders. Strong Excel skills are valued.",
    location: "Bengaluru",
    min: 500000,
    max: 800000,
    cgpa: 7.0,
    degrees: ["B.Tech", "MCA", "B.Sc"],
    years: [2025, 2026],
    deadline: dateOffset(18),
    skills: ["SQL", "Python", "Power BI", "Excel", "Data Visualization"],
  });
  await mkJob("mltrainee", "orbit", {
    title: "ML Engineer Trainee",
    description:
      "Develop NLP and machine learning models using Python, scikit-learn and TensorFlow. Work on text classification, TF-IDF similarity and deployment with Flask or FastAPI.",
    location: "Remote",
    min: 600000,
    max: 900000,
    cgpa: 8.0,
    degrees: ["B.Tech"],
    years: [2026],
    deadline: dateOffset(25),
    skills: ["Python", "Machine Learning", "NLP", "scikit-learn", "TensorFlow"],
  });
  await mkJob("embedded", "zenith", {
    title: "Embedded Systems Engineer",
    description:
      "Write firmware in C and C++ for Arduino, ESP32 and Raspberry Pi based robots. Integrate sensors, MQTT messaging and IoT dashboards. Python scripting for testing.",
    location: "Thiruvananthapuram",
    min: 400000,
    max: 650000,
    cgpa: 6.5,
    degrees: ["B.Tech"],
    years: [2026],
    deadline: dateOffset(22),
    skills: ["C", "C++", "Embedded Systems", "Arduino", "IoT"],
  });
  await mkJob("roboticsintern", "zenith", {
    title: "Robotics Software Intern",
    description:
      "Help build computer-vision features with OpenCV and Python for service robots, and test speech and face-recognition modules on Raspberry Pi.",
    type: "internship",
    location: "Thiruvananthapuram",
    min: 12000,
    max: 20000,
    cgpa: 6.0,
    degrees: [],
    years: [],
    deadline: dateOffset(10),
    skills: ["Python", "OpenCV", "Raspberry Pi"],
  });
  await mkJob("webintern", "nova", {
    title: "Web Developer Intern",
    description:
      "Short internship building responsive user interfaces with HTML, CSS, JavaScript and React. Mentored by senior engineers.",
    type: "internship",
    location: "Kochi",
    min: 10000,
    max: 15000,
    cgpa: null,
    degrees: [],
    years: [],
    deadline: dateOffset(-5),
    skills: ["HTML", "CSS", "JavaScript", "React"],
    status: "closed",
  });

  // ---- applications in different statuses (real match computation) ----
  const corpus = Object.values(J).map((j) => `${j.title}\n${j.description}`);
  const apply = async (sk: string, jk: string, status: string, note?: string) => {
    const s = S[sk],
      j = J[jk];
    const ctx = await loadStudentContext(s.id);
    const m = computeMatch({
      student: ctx.student,
      job: {
        ...j,
        minCgpa: j.cgpa,
        eligibleDegrees: j.degrees || [],
        eligibleYears: j.years || [],
        status: "open",
        deadline: "2999-01-01",
      },
      corpusTexts: corpus,
    });
    const r = await query(
      "INSERT INTO applications (job_id, student_id, resume_id, status, match_score, eligible, match_json, applied_at) VALUES (?,?,?,?,?,?,?,?)",
      [
        j.id,
        s.id,
        s.resumeId,
        status,
        m.score,
        m.eligible ? 1 : 0,
        toJson({
          matchedSkills: m.matchedSkills,
          missingSkills: m.missingSkills,
          reasons: m.reasons,
          eligibility: m.eligibility,
          breakdown: m.breakdown,
        }),
        dayOffset(-Math.floor(Math.random() * 6) - 1, 11),
      ],
    );
    const paths: Record<string, string[]> = {
      Applied: [],
      "Under Review": ["Under Review"],
      Shortlisted: ["Under Review", "Shortlisted"],
      "Interview Scheduled": ["Under Review", "Shortlisted", "Interview Scheduled"],
      Selected: ["Under Review", "Shortlisted", "Interview Scheduled", "Selected"],
      Rejected: ["Under Review", "Rejected"],
    };
    const path = paths[status] ?? [];
    let prev: string | null = null;
    for (const st of ["Applied", ...path]) {
      const companyKey = Object.keys(companies).find((k) => companies[k].id === j.companyId);
      const changedBy = prev && companyKey ? companies[companyKey].hr : s.id;
      await query(
        "INSERT INTO application_status_history (application_id, old_status, new_status, changed_by, note) VALUES (?,?,?,?,?)",
        [r.insertId, prev, st, changedBy, note && st === status ? note : null],
      );
      prev = st;
    }
    return r.insertId;
  };
  const a1 = await apply("aarav", "fullstack", "Shortlisted");
  const a2 = await apply("karthik", "fullstack", "Applied");
  const a3 = await apply("aarav", "webintern", "Rejected", "Position closed");
  const a4 = await apply("diya", "mltrainee", "Interview Scheduled");
  const a5 = await apply("sneha", "analyst", "Under Review");
  const a6 = await apply("diya", "analyst", "Selected");
  const a7 = await apply("rohan", "embedded", "Shortlisted");
  const a8 = await apply("rohan", "roboticsintern", "Applied");
  const a9 = await apply("karthik", "javaintern", "Under Review");
  await apply("sneha", "mltrainee", "Applied");
  await query(
    "INSERT INTO interviews (application_id, scheduled_at, mode, location, notes, created_by) VALUES (?,?,?,?,?,?)",
    [
      a4,
      dayOffset(4, 14),
      "online",
      "https://meet.example.com/demo-room",
      "Technical round — bring your project demo.",
      companies.orbit.hr,
    ],
  );
  await query(
    "INSERT INTO interviews (application_id, scheduled_at, mode, location, status, attended, created_by) VALUES (?,?,?,?,?,?,?)",
    [
      a6,
      dayOffset(-8, 11),
      "in-person",
      "Orbit Analytics, Bengaluru",
      "completed",
      1,
      companies.orbit.hr,
    ],
  );

  // ---- placement results ----
  await query(
    `INSERT INTO placement_results (student_id, company_id, job_id, drive_id, result, package_lpa, recorded_by) VALUES
    (?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?)`,
    [
      S.diya.id,
      companies.orbit.id,
      J.analyst.id,
      null,
      "selected",
      6.5,
      companies.orbit.hr,
      S.p1.id,
      companies.nova.id,
      null,
      drive2,
      "joined",
      5.0,
      placementId,
      S.p2.id,
      companies.orbit.id,
      null,
      drive2,
      "joined",
      6.0,
      placementId,
      S.p3.id,
      companies.nova.id,
      null,
      drive2,
      "offered",
      4.2,
      placementId,
    ],
  );

  // ---- announcements & notifications ----
  await query(
    "INSERT INTO announcements (title, body, audience, created_by) VALUES (?,?,?,?),(?,?,?,?)",
    [
      "Welcome to the Smart Placement Portal (Demo)",
      "Upload your resume, review your ATS score, and apply for jobs matching your skills. This is demo data.",
      "all",
      placementId,
      "Pre-placement talk: Nova Systems (Demo)",
      "Eligible CS/IT students of the 2026 batch: please register for the Nova Systems drive before the deadline.",
      "student",
      placementId,
    ],
  );
  await query(
    "INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?)",
    [
      S.aarav.id,
      "Application Shortlisted",
      "Your application for Full Stack Developer at Nova Systems (Demo) has been shortlisted.",
      "status",
      "/student/applications",
      S.diya.id,
      "Interview scheduled",
      "ML Engineer Trainee at Orbit Analytics (Demo): online interview scheduled.",
      "interview",
      "/student/applications",
      adminId,
      "New recruiter awaiting approval",
      "PendingCo Labs (Demo) registered and needs verification.",
      "approval",
      "/admin/companies",
    ],
  );
  await query(
    "INSERT INTO audit_logs (user_id, action, entity, details) VALUES (?,?,?,?),(?,?,?,?)",
    [
      adminId,
      "seed.demo_data",
      "system",
      "Demo data inserted (fictional)",
      adminId,
      "admin.company_approved",
      "company",
      "Seed: approved demo companies",
    ],
  );
  log(
    `Seeded ${Object.keys(S).length} students, ${Object.keys(companies).length} companies, ${Object.keys(J).length} jobs.`,
  );
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (async () => {
    if (process.env.NODE_ENV === "production") {
      console.error("Refusing to seed demo data in production. Set NODE_ENV to development/test.");
      process.exit(1);
    }
    await initDb({});
    const did = await seed();
    if (did) {
      console.log(
        `\nDemo accounts (password for ALL: ${config.seedPassword}) — CHANGE BEFORE ANY REAL DEPLOYMENT`,
      );
      console.log("  admin       admin@demo.edu");
      console.log("  placement   placement@demo.edu");
      console.log(
        "  hr          hr.nova@demo.edu | hr.orbit@demo.edu | hr.zenith@demo.edu  (approved)   hr.pending@demo.edu (awaiting approval -> cannot log in yet)",
      );
      console.log(
        "  student     aarav@demo.edu | diya@demo.edu | rohan@demo.edu | meera@demo.edu | karthik@demo.edu | sneha@demo.edu | dev@demo.edu",
      );
    }
    await pool.end();
  })().catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  });
}
