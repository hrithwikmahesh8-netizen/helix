// ⚠️ DEMO DATA ONLY — fictional records so the product can be explored without a backend.
// Dates are generated relative to "today" so the demo never looks stale.
// Replace with calls in src/lib/api.ts once the Node.js + Express + MySQL API exists.
import { pickQuestions } from "./aptitude";
import type {
  Announcement,
  Application,
  AppNotification,
  AptitudeTest,
  AuditEvent,
  Candidate,
  CompanyProfile,
  CompanyRequest,
  Drive,
  Job,
  PlatformUser,
  StudentProfile,
  TestAttempt,
} from "./types";

const DAY = 86_400_000;
const at = (n: number) => new Date(Date.now() + n * DAY);
export const dayISO = (n: number) => at(n).toISOString().slice(0, 10);
const stamp = (n: number, hour = 9) => {
  const d = at(n);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
const localStamp = (n: number, h: number, m = 0) =>
  `${dayISO(n)}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

export const DEMO_STUDENT_KEY = "demo:student";

export const demoProfile: StudentProfile = {
  name: "Aarav Mehta",
  email: "aarav.mehta@demo.edu",
  college: "Northfield Institute of Technology",
  branch: "B.Tech Computer Science",
  degree: "B.Tech",
  gradYear: 2027,
  cgpa: 8.6,
  headline: "Full-stack developer · loves data-heavy products",
  skills: [
    "JavaScript",
    "TypeScript",
    "React",
    "Node.js",
    "SQL",
    "Python",
    "Git",
    "HTML",
    "CSS",
    "REST",
    "Tailwind",
    "Data Structures",
  ],
  location: "Pune, India",
  phone: "",
  linkedin: "",
  github: "",
  projects: [
    {
      title: "CampusCart",
      description: "Marketplace with Node.js and MySQL; 500+ students onboarded",
      link: "",
    },
  ],
  experience: [
    {
      company: "Brightline Apps",
      role: "Software Intern",
      duration: "Summer 2026",
      description: "React dashboard used by 1,200 users",
    },
  ],
  resumeText: "",
};

export const blankProfile = (name: string, email: string): StudentProfile => ({
  name,
  email,
  college: "",
  branch: "",
  degree: "B.Tech",
  gradYear: new Date().getFullYear() + 1,
  cgpa: 0,
  headline: "",
  skills: [],
  location: "",
  phone: "",
  linkedin: "",
  github: "",
  projects: [],
  experience: [],
  resumeText: "",
});

export const demoCompany: CompanyProfile = {
  name: "Lumen Labs",
  industry: "SaaS",
  website: "https://lumenlabs.demo",
  about: "Analytics console used by 3,000+ retail teams.",
  status: "Approved",
};

const open = (
  deadlineDays: number,
  minCgpa: number | null = 7,
  years: number[] = [2026, 2027],
): Pick<Job, "status" | "minCgpa" | "eligibleYears" | "deadline"> => ({
  status: "open",
  minCgpa,
  eligibleYears: years,
  deadline: dayISO(deadlineDays),
});

export const demoJobs: Job[] = [
  {
    id: "j1",
    title: "Frontend Engineer I",
    company: "Lumen Labs",
    logo: "LL",
    location: "Bengaluru",
    remote: false,
    type: "Full-time",
    salary: "₹14–18 LPA",
    postedDaysAgo: 2,
    skills: ["React", "TypeScript", "CSS", "REST"],
    niceToHave: ["Next.js", "Figma"],
    description:
      "Build the analytics console used by 3,000+ retail teams. You'll own components end-to-end, from design review to performance budgets.",
    openings: 3,
    ...open(17, 7.5),
  },
  {
    id: "j2",
    title: "Backend Developer",
    company: "Quanta Pay",
    logo: "QP",
    location: "Pune",
    remote: true,
    type: "Full-time",
    salary: "₹12–16 LPA",
    postedDaysAgo: 5,
    skills: ["Node.js", "Express", "MySQL", "REST", "Docker"],
    niceToHave: ["Redis", "AWS"],
    description:
      "Design payment APIs that settle ₹200 Cr monthly. Strong fundamentals in databases and API design expected.",
    openings: 2,
    ...open(9, 7),
  },
  {
    id: "j3",
    title: "ML Engineering Intern",
    company: "Northwind AI",
    logo: "NA",
    location: "Hyderabad",
    remote: false,
    type: "Internship",
    salary: "₹45k / month",
    postedDaysAgo: 1,
    skills: ["Python", "Machine Learning", "Pandas", "SQL"],
    niceToHave: ["PyTorch", "NLP"],
    description:
      "Ship ranking models for a job-matching engine. Six-month internship with PPO opportunity.",
    openings: 4,
    ...open(32, 8),
  },
  {
    id: "j4",
    title: "Full-stack SDE",
    company: "Orbital Commerce",
    logo: "OC",
    location: "Mumbai",
    remote: true,
    type: "Full-time",
    salary: "₹16–22 LPA",
    postedDaysAgo: 8,
    skills: ["React", "Node.js", "TypeScript", "PostgreSQL", "Git"],
    niceToHave: ["GraphQL", "AWS"],
    description: "Own checkout flows across web and API for a fast-growing D2C platform.",
    openings: 2,
    ...open(12, 7.5),
  },
  {
    id: "j5",
    title: "Cloud Support Associate",
    company: "Stratus Systems",
    logo: "SS",
    location: "Chennai",
    remote: false,
    type: "Full-time",
    salary: "₹8–10 LPA",
    postedDaysAgo: 12,
    skills: ["Linux", "AWS", "Docker", "Git"],
    niceToHave: ["Kubernetes", "Python"],
    description:
      "Help enterprise customers run reliable infrastructure. Rotational shifts, strong learning path.",
    openings: 6,
    ...open(5, 6.5),
  },
  {
    id: "j6",
    title: "Data Analyst Intern",
    company: "Pulse Health",
    logo: "PH",
    location: "Pune",
    remote: true,
    type: "Internship",
    salary: "₹30k / month",
    postedDaysAgo: 3,
    skills: ["SQL", "Python", "Pandas"],
    niceToHave: ["Machine Learning"],
    description: "Turn hospital operations data into dashboards that cut patient wait times.",
    openings: 2,
    ...open(8, 7),
  },
  {
    id: "j7",
    title: "UI Engineer (Design Systems)",
    company: "Kite Studio",
    logo: "KS",
    location: "Remote",
    remote: true,
    type: "Contract",
    salary: "₹1.2L / month",
    postedDaysAgo: 6,
    skills: ["React", "CSS", "Tailwind", "Figma"],
    niceToHave: ["TypeScript"],
    description: "Build and document a component library used across five product teams.",
    openings: 1,
    ...open(19, 7),
  },
  {
    id: "j8",
    title: "Java Developer Trainee",
    company: "Ironbridge Tech",
    logo: "IT",
    location: "Noida",
    remote: false,
    type: "Full-time",
    salary: "₹6.5–8 LPA",
    postedDaysAgo: 15,
    skills: ["Java", "Spring Boot", "SQL", "Data Structures"],
    niceToHave: ["Docker"],
    description: "Structured 3-month training followed by placement on banking projects.",
    openings: 10,
    ...open(25, 6),
  },
];

export const demoApplications: Application[] = [
  { id: "a1", jobId: "j4", appliedOn: dayISO(-20), status: "Interview" },
  { id: "a2", jobId: "j6", appliedOn: dayISO(-14), status: "Shortlisted" },
  { id: "a3", jobId: "j5", appliedOn: dayISO(-30), status: "Rejected" },
  { id: "a4", jobId: "j7", appliedOn: dayISO(-9), status: "Screening" },
];

const me = {
  name: demoProfile.name,
  college: "Northfield IT",
  branch: "CSE",
  cgpa: demoProfile.cgpa,
  skills: demoProfile.skills,
  atsScore: 81,
  studentKey: DEMO_STUDENT_KEY,
};

export const demoCandidates: Candidate[] = [
  {
    id: "c1",
    name: "Ishita Rao",
    college: "Northfield IT",
    branch: "CSE",
    cgpa: 9.1,
    skills: ["React", "TypeScript", "CSS", "REST", "Next.js"],
    atsScore: 88,
    jobId: "j1",
    status: "Shortlisted",
  },
  {
    id: "c2",
    name: "Kabir Singh",
    college: "Riverdale Univ.",
    branch: "IT",
    cgpa: 8.2,
    skills: ["React", "CSS", "JavaScript"],
    atsScore: 71,
    jobId: "j1",
    status: "Applied",
  },
  {
    id: "c3",
    name: "Meera Iyer",
    college: "Northfield IT",
    branch: "CSE",
    cgpa: 8.8,
    skills: ["React", "TypeScript", "REST", "Figma"],
    atsScore: 82,
    jobId: "j1",
    status: "Interview",
    interviewAt: localStamp(3, 10, 30),
    interviewMode: "online",
  },
  {
    id: "c4",
    name: "Rohan Das",
    college: "Eastgate College",
    branch: "ECE",
    cgpa: 7.6,
    skills: ["HTML", "CSS", "React"],
    atsScore: 58,
    jobId: "j1",
    status: "Applied",
  },
  {
    id: "c5",
    name: "Sana Qureshi",
    college: "Riverdale Univ.",
    branch: "CSE",
    cgpa: 8.9,
    skills: ["Node.js", "Express", "MySQL", "REST", "Docker", "Redis"],
    atsScore: 91,
    jobId: "j2",
    status: "Screening",
  },
  {
    id: "c6",
    name: "Vikram Nair",
    college: "Northfield IT",
    branch: "CSE",
    cgpa: 7.9,
    skills: ["Node.js", "MySQL", "REST"],
    atsScore: 67,
    jobId: "j2",
    status: "Applied",
  },
  {
    id: "c7",
    name: "Ananya Ghosh",
    college: "Eastgate College",
    branch: "CSE",
    cgpa: 9.3,
    skills: ["Python", "Machine Learning", "Pandas", "SQL", "PyTorch"],
    atsScore: 93,
    jobId: "j3",
    status: "Offer",
  },
  {
    id: "c8",
    name: "Dev Patel",
    college: "Northfield IT",
    branch: "AI&DS",
    cgpa: 8.4,
    skills: ["Python", "Pandas", "SQL"],
    atsScore: 74,
    jobId: "j3",
    status: "Applied",
  },
  {
    id: "c9",
    ...me,
    jobId: "j4",
    status: "Interview",
    interviewAt: localStamp(2, 11, 0),
    interviewMode: "online",
  },
  { id: "c10", ...me, jobId: "j6", status: "Shortlisted" },
  { id: "c11", ...me, jobId: "j5", status: "Rejected" },
  { id: "c12", ...me, jobId: "j7", status: "Screening" },
];

export const demoNotifications: AppNotification[] = [
  {
    id: "n1",
    title: "Interview scheduled",
    body: "Orbital Commerce — technical round in 2 days, 11:00 AM.",
    at: stamp(-1, 9),
    read: false,
    kind: "interview",
    to: DEMO_STUDENT_KEY,
  },
  {
    id: "n2",
    title: "New 92% match",
    body: "Frontend Engineer I at Lumen Labs fits your profile.",
    at: stamp(-2, 16),
    read: false,
    kind: "match",
    to: DEMO_STUDENT_KEY,
  },
  {
    id: "n3",
    title: "You were shortlisted",
    body: "Pulse Health moved you to Shortlisted.",
    at: stamp(-3, 11),
    read: true,
    kind: "status",
    to: DEMO_STUDENT_KEY,
  },
  {
    id: "n4",
    title: "Placement drive open",
    body: "Quanta Pay campus drive — register soon.",
    at: stamp(-5, 8),
    read: true,
    kind: "drive",
    to: "role:student",
  },
  {
    id: "n5",
    title: "New applicant",
    body: "Kabir Singh applied to Frontend Engineer I.",
    at: stamp(-1, 14),
    read: false,
    kind: "status",
    to: "role:hr",
  },
  {
    id: "n6",
    title: "Company approval pending",
    body: "3 companies are waiting for review.",
    at: stamp(-1, 10),
    read: false,
    kind: "system",
    to: "role:admin",
  },
  {
    id: "n7",
    title: "Drive registrations rising",
    body: "Autumn Tech Job Fair is 80% full.",
    at: stamp(-1, 10),
    read: false,
    kind: "drive",
    to: "role:placement",
  },
];

export const demoDrives: Drive[] = [
  {
    id: "d1",
    company: "Quanta Pay",
    title: "Backend Engineering Drive",
    date: dayISO(4),
    venue: "Main Auditorium",
    kind: "Drive",
    registered: 212,
    capacity: 250,
    attended: 0,
    description: "On-campus backend hiring for the 2027 batch.",
    minCgpa: 7,
  },
  {
    id: "d2",
    company: "Multiple (24)",
    title: "Autumn Tech Job Fair",
    date: dayISO(8),
    venue: "Innovation Block",
    kind: "Job Fair",
    registered: 640,
    capacity: 800,
    attended: 0,
    description: "24 product and services companies. Open to all branches.",
    minCgpa: null,
  },
  {
    id: "d3",
    company: "Ironbridge Tech",
    title: "Mass Recruitment Drive",
    date: dayISO(-60),
    venue: "Seminar Hall B",
    kind: "Drive",
    registered: 380,
    capacity: 400,
    attended: 341,
    description: "Banking-project trainee hiring.",
    minCgpa: 6,
  },
  {
    id: "d4",
    company: "Northwind AI",
    title: "ML Internship Hiring",
    date: dayISO(-66),
    venue: "Lab Complex",
    kind: "Drive",
    registered: 120,
    capacity: 120,
    attended: 109,
    description: "Six-month ML internship with PPO.",
    minCgpa: 8,
  },
];

export const demoAnnouncements: Announcement[] = [
  {
    id: "an1",
    title: "Resume lab is open for the season",
    body: "Upload a PDF or DOCX, review extracted skills, and apply only where you are eligible.",
    from: "Placement Cell",
    at: stamp(-24, 8),
  },
  {
    id: "an2",
    title: "Quanta Pay drive — register before it fills",
    body: "Backend Engineering Drive in the Main Auditorium. Min CGPA 7.0.",
    from: "Placement Cell",
    at: stamp(-3, 10),
  },
];

export const demoAudit: AuditEvent[] = [
  { id: "au1", actor: "Platform Admin", action: "Approved Lumen Labs", at: stamp(-180, 9) },
  { id: "au2", actor: "Dr. S. Raman", action: "Opened Autumn Tech Job Fair", at: stamp(-14, 11) },
];

export const demoUsers: PlatformUser[] = [
  {
    id: "u1",
    name: "Aarav Mehta",
    email: "aarav.mehta@demo.edu",
    role: "student",
    active: true,
    joined: dayISO(-160),
  },
  {
    id: "u2",
    name: "Priya Kapoor",
    email: "priya@lumenlabs.demo",
    role: "hr",
    active: true,
    joined: dayISO(-190),
  },
  {
    id: "u3",
    name: "Dr. S. Raman",
    email: "tpo@northfield.demo",
    role: "placement",
    active: true,
    joined: dayISO(-220),
  },
  {
    id: "u4",
    name: "Neha Joshi",
    email: "neha.j@demo.edu",
    role: "student",
    active: false,
    joined: dayISO(-120),
  },
  {
    id: "u5",
    name: "Arjun Malhotra",
    email: "arjun@quantapay.demo",
    role: "hr",
    active: true,
    joined: dayISO(-100),
  },
  {
    id: "u6",
    name: "Platform Admin",
    email: "admin@helix.demo",
    role: "admin",
    active: true,
    joined: dayISO(-250),
  },
  {
    id: "u7",
    name: "Farah Khan",
    email: "farah.k@demo.edu",
    role: "student",
    active: true,
    joined: dayISO(-110),
  },
];

export const demoCompanies: CompanyRequest[] = [
  {
    id: "co1",
    name: "Vertex Robotics",
    industry: "Hardware / AI",
    contact: "hr@vertex.demo",
    status: "Pending",
  },
  {
    id: "co2",
    name: "Saffron Fintech",
    industry: "Financial services",
    contact: "talent@saffron.demo",
    status: "Pending",
  },
  {
    id: "co3",
    name: "BlueOak Logistics",
    industry: "Supply chain",
    contact: "people@blueoak.demo",
    status: "Pending",
  },
  {
    id: "co4",
    name: "Lumen Labs",
    industry: "SaaS",
    contact: "priya@lumenlabs.demo",
    status: "Approved",
  },
];

export const demoTests: AptitudeTest[] = [
  {
    id: "t1",
    title: "Lumen Labs — online assessment",
    company: "Lumen Labs",
    jobId: "j1",
    durationMin: 15,
    open: true,
    createdOn: dayISO(-6),
    questions: pickQuestions({ Quantitative: 3, Logical: 3, Technical: 4 }),
  },
  {
    id: "t2",
    title: "Quanta Pay — screening round",
    company: "Quanta Pay",
    jobId: "j2",
    durationMin: 12,
    open: true,
    createdOn: dayISO(-4),
    questions: pickQuestions({ Logical: 2, Quantitative: 2, Technical: 4 }),
  },
];

export const demoAttempts: TestAttempt[] = [
  {
    id: "at1",
    testId: "t1",
    studentName: "Ishita Rao",
    studentKey: "seed:ishita",
    correct: 9,
    total: 10,
    percent: 90,
    takenOn: dayISO(-3),
    secondsUsed: 612,
  },
  {
    id: "at2",
    testId: "t1",
    studentName: "Meera Iyer",
    studentKey: "seed:meera",
    correct: 8,
    total: 10,
    percent: 80,
    takenOn: dayISO(-3),
    secondsUsed: 701,
  },
  {
    id: "at3",
    testId: "t1",
    studentName: "Kabir Singh",
    studentKey: "seed:kabir",
    correct: 6,
    total: 10,
    percent: 60,
    takenOn: dayISO(-2),
    secondsUsed: 540,
  },
  {
    id: "at4",
    testId: "t2",
    studentName: "Sana Qureshi",
    studentKey: "seed:sana",
    correct: 7,
    total: 8,
    percent: 88,
    takenOn: dayISO(-2),
    secondsUsed: 466,
  },
];

function monthLabel(back: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - back);
  return d.toLocaleString("en", { month: "short" });
}
export const demoAtsHistory = [52, 58, 63, 69, 74, 81].map((score, i) => ({
  month: monthLabel(5 - i),
  score,
}));

export const demoSampleResume = `AARAV MEHTA — Full-stack Developer
Pune, India · aarav.mehta@demo.edu · github.com/aaravmehta-demo

EDUCATION
B.Tech Computer Science, Northfield Institute of Technology (2023–2027) — CGPA 8.6

EXPERIENCE
Software Intern, Brightline Apps (Summer 2026)
- Built a React + TypeScript dashboard used by 1,200 users
- Optimized SQL queries, reducing report load time by 40%
- Implemented REST endpoints in Node.js for inventory sync

PROJECTS
CampusCart — Developed a marketplace with Node.js and MySQL; 500+ students onboarded
StudyBuddy — Designed a Python recommender that improved retention by 18%

SKILLS
JavaScript, TypeScript, React, Node.js, SQL, Python, Git, HTML, CSS, Tailwind, Data Structures

ACHIEVEMENTS
Top 5% in national coding contest; led a 4-member hackathon team to 1st place`;

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const platformStats = [0, 1, 2, 3, 4, 5].map((i) => {
  const d = new Date();
  d.setMonth(d.getMonth() - (5 - i));
  return {
    month: months[d.getMonth()]!,
    students: [1200, 1650, 2100, 2900, 3600, 4380][i]!,
    recruiters: [80, 110, 135, 170, 214, 251][i]!,
    placements: [40, 72, 118, 190, 276, 342][i]!,
  };
});
