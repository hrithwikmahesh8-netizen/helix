// Maps Helix API responses into the frontend domain types used by the screens.
// The screens keep reading the same store shape in both demo and API mode.
import { api, type ApiUser } from "./api-client";
import { blankProfile } from "./demo-data";
import type {
  Announcement,
  AppNotification,
  Application,
  ApplicationStatus,
  AptitudeTest,
  TestAttempt,
  AuditEvent,
  Candidate,
  CompanyProfile,
  CompanyRequest,
  Drive,
  Job,
  PlatformUser,
  Role,
  StudentProfile,
} from "./types";

interface Raw {
  action?: unknown;
  applicants?: unknown;
  applicationId?: unknown;
  applications?: unknown;
  appliedAt?: unknown;
  atsScore?: unknown;
  author?: unknown;
  body?: unknown;
  cgpa?: unknown;
  companies?: unknown;
  company?: unknown;
  companyName?: unknown;
  contactEmail?: unknown;
  createdAt?: unknown;
  created_at?: unknown;
  date?: unknown;
  deadline?: unknown;
  degree?: unknown;
  department?: unknown;
  description?: unknown;
  drives?: unknown;
  duration?: unknown;
  eligibleYears?: unknown;
  email?: unknown;
  experience?: unknown;
  fairs?: unknown;
  githubUrl?: unknown;
  graduationYear?: unknown;
  headline?: unknown;
  hrEmail?: unknown;
  id?: unknown;
  industry?: unknown;
  interview?: unknown;
  interviews?: unknown;
  jobId?: unknown;
  jobTitle?: unknown;
  jobType?: unknown;
  jobs?: unknown;
  link?: unknown;
  linkedinUrl?: unknown;
  location?: unknown;
  logs?: unknown;
  matchedSkills?: unknown;
  message?: unknown;
  minCgpa?: unknown;
  mode?: unknown;
  name?: unknown;
  openings?: unknown;
  phone?: unknown;
  profile?: unknown;
  projects?: unknown;
  read?: unknown;
  registered?: unknown;
  registration?: unknown;
  requiredSkills?: unknown;
  result?: unknown;
  results?: unknown;
  role?: unknown;
  salaryMax?: unknown;
  salaryMin?: unknown;
  scheduledAt?: unknown;
  skills?: unknown;
  status?: unknown;
  studentId?: unknown;
  studentName?: unknown;
  title?: unknown;
  type?: unknown;
  user?: unknown;
  users?: unknown;
  venue?: unknown;
  verificationStatus?: unknown;
  website?: unknown;
  answer?: unknown;
  attempts?: unknown;
  explanation?: unknown;
  options?: unknown;
  category?: unknown;
  correct?: unknown;
  durationMin?: unknown;
  open?: unknown;
  percent?: unknown;
  questions?: unknown;
  secondsUsed?: unknown;
  takenAt?: unknown;
  testId?: unknown;
  tests?: unknown;
  text?: unknown;
  total?: unknown;
  [key: string]: unknown;
}

const DAY = 86_400_000;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "??";

const salaryText = (min: unknown, max: unknown) => {
  const a = min == null ? null : Number(min);
  const b = max == null ? null : Number(max);
  if (a && b) return `₹${a}–${b}`;
  if (a) return `₹${a}+`;
  if (b) return `Up to ₹${b}`;
  return "Not disclosed";
};

const daysSince = (value: unknown) => {
  const t = Date.parse(String(value ?? ""));
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / DAY));
};

const day = (value: unknown) => String(value ?? "").slice(0, 10);

/** API status -> frontend pipeline status */
export function mapApiStatus(status: unknown): ApplicationStatus {
  switch (status) {
    case "Under Review":
      return "Screening";
    case "Interview Scheduled":
      return "Interview";
    case "Selected":
      return "Offer";
    case "Shortlisted":
      return "Shortlisted";
    case "Rejected":
      return "Rejected";
    default:
      return "Applied";
  }
}

/** Frontend status -> API status (null means the API has no direct status move). */
export function mapFrontStatus(status: ApplicationStatus): string | null {
  switch (status) {
    case "Screening":
      return "Under Review";
    case "Interview":
      return "Interview Scheduled";
    case "Offer":
      return "Selected";
    case "Applied":
    case "Shortlisted":
    case "Rejected":
      return status;
    default:
      return null;
  }
}

export function mapCompanyStatus(value: unknown): CompanyRequest["status"] {
  switch (String(value ?? "").toLowerCase()) {
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return "Pending";
  }
}

export function mapJob(raw: Raw): Job {
  const company = String(raw.companyName ?? "");
  const location = String(raw.location ?? "");
  return {
    id: String(raw.id),
    title: String(raw.title ?? ""),
    company,
    logo: initials(company),
    location,
    remote: /remote|work from home/i.test(location),
    type: raw.jobType === "internship" ? "Internship" : "Full-time",
    salary: salaryText(raw.salaryMin, raw.salaryMax),
    postedDaysAgo: daysSince(raw.createdAt),
    skills: Array.isArray(raw.requiredSkills) ? raw.requiredSkills.map(String) : [],
    niceToHave: [],
    description: String(raw.description ?? ""),
    openings: Number(raw.openings ?? 1) || 1,
    status: raw.status === "closed" ? "closed" : "open",
    minCgpa: raw.minCgpa == null ? null : Number(raw.minCgpa),
    eligibleYears: Array.isArray(raw.eligibleYears)
      ? raw.eligibleYears.map(Number).filter((n: number) => !Number.isNaN(n))
      : [],
    deadline: day(raw.deadline),
  };
}

export function mapProfile(raw: Raw): StudentProfile {
  const base = blankProfile(String(raw?.name ?? ""), String(raw?.email ?? ""));
  return {
    ...base,
    name: String(raw?.name ?? base.name),
    email: String(raw?.email ?? base.email),
    phone: String(raw?.phone ?? ""),
    college: "",
    branch: String(raw?.department ?? ""),
    degree: String(raw?.degree ?? base.degree),
    gradYear: Number(raw?.graduationYear ?? base.gradYear) || base.gradYear,
    cgpa: Number(raw?.cgpa ?? 0) || 0,
    headline: String(raw?.headline ?? ""),
    skills: Array.isArray(raw?.skills) ? raw.skills.map(String) : [],
    location: String(raw?.location ?? ""),
    linkedin: String(raw?.linkedinUrl ?? ""),
    github: String(raw?.githubUrl ?? ""),
    projects: Array.isArray(raw?.projects)
      ? raw.projects.map((p: Raw) => ({
          title: String(p?.title ?? ""),
          description: String(p?.description ?? ""),
          link: String(p?.link ?? ""),
        }))
      : [],
    experience: Array.isArray(raw?.experience)
      ? raw.experience.map((e: Raw) => ({
          company: String(e?.company ?? ""),
          role: String(e?.role ?? ""),
          duration: String(e?.duration ?? ""),
          description: String(e?.description ?? ""),
        }))
      : [],
    resumeText: "",
  };
}

/** Frontend profile -> API payload for PUT /students/me (college has no API field). */
export function profileToApiPayload(p: StudentProfile): Record<string, unknown> {
  const payload: Raw = {
    name: p.name,
    phone: p.phone,
    department: p.branch,
    degree: p.degree,
    headline: p.headline,
    location: p.location,
    linkedinUrl: p.linkedin,
    githubUrl: p.github,
    skills: p.skills,
    projects: p.projects.map((x) => ({
      title: x.title,
      description: x.description,
      link: x.link,
    })),
    experience: p.experience.map((x) => ({
      company: x.company,
      role: x.role,
      duration: x.duration,
      description: x.description,
    })),
  };
  if (p.cgpa > 0 && p.cgpa <= 10) payload.cgpa = p.cgpa;
  if (p.gradYear > 2000) payload.graduationYear = p.gradYear;
  return payload;
}

export function mapNotification(raw: Raw): AppNotification {
  const type = String(raw.type ?? "");
  const kind: AppNotification["kind"] = /interview/.test(type)
    ? "interview"
    : /drive|fair/.test(type)
      ? "drive"
      : /application|status|result/.test(type)
        ? "status"
        : "system";
  return {
    id: String(raw.id),
    title: String(raw.title ?? ""),
    body: String(raw.message ?? raw.body ?? ""),
    at: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    read: !!raw.read,
    kind,
    // The API scopes notifications to the signed-in user, so no audience filter is needed.
  };
}

export function mapAnnouncement(raw: Raw): Announcement {
  return {
    id: String(raw.id),
    title: String(raw.title ?? ""),
    body: String(raw.body ?? ""),
    from: String(raw.author ?? "Placement Cell"),
    at: String(raw.createdAt ?? new Date().toISOString()),
  };
}

export function mapApplication(raw: Raw): Application {
  return {
    id: String(raw.id),
    jobId: String(raw.jobId),
    appliedOn: day(raw.appliedAt),
    status: mapApiStatus(raw.status),
    // Closed jobs drop out of the student job list, so keep the API's title/company here.
    ...(raw.jobTitle != null ? { jobTitle: String(raw.jobTitle) } : {}),
    ...(raw.companyName != null ? { jobCompany: String(raw.companyName) } : {}),
  };
}

export function mapDrive(raw: Raw): Drive {
  const companies = Array.isArray(raw.companies) ? raw.companies : [];
  const registered = Number(raw.registered ?? 0) || 0;
  return {
    id: `drive:${raw.id}`,
    company:
      companies
        .map((c: Raw) => String(c.name))
        .filter(Boolean)
        .join(", ") || "Multiple",
    title: String(raw.title ?? ""),
    date: day(raw.date),
    venue: String(raw.venue ?? ""),
    kind: "Drive",
    registered,
    capacity: Math.max(registered, 100),
    attended: Number(raw["attended"] ?? 0) || 0,
    description: String(raw.description ?? ""),
    minCgpa: raw.minCgpa == null ? null : Number(raw.minCgpa),
  };
}

export function mapFair(raw: Raw): Drive {
  const companies = Array.isArray(raw.companies) ? raw.companies : [];
  const registered = Number(raw.registered ?? 0) || 0;
  return {
    id: `fair:${raw.id}`,
    company:
      companies
        .map((c: Raw) => String(c.name))
        .filter(Boolean)
        .join(", ") || "Multiple",
    title: String(raw.title ?? ""),
    date: day(raw.date),
    venue: String(raw.venue ?? ""),
    kind: "Job Fair",
    registered,
    capacity: Math.max(registered, 100),
    attended: Number(raw["attended"] ?? 0) || 0,
    description: String(raw.description ?? ""),
    minCgpa: null,
  };
}

export function mapAdminUser(raw: Raw): PlatformUser {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ""),
    email: String(raw.email ?? ""),
    role: raw.role as Role,
    active: raw.status === "active",
    joined: day(raw.createdAt),
  };
}

export function mapAdminCompany(raw: Raw): CompanyRequest {
  return {
    id: String(raw.id),
    name: String(raw.name ?? ""),
    industry: String(raw.industry ?? ""),
    contact: String(raw.contactEmail || raw.hrEmail || ""),
    status: mapCompanyStatus(raw.verificationStatus),
  };
}

export function mapAudit(raw: Raw): AuditEvent {
  return {
    id: String(raw.id),
    actor: String(raw.user || "System"),
    action: String(raw.action ?? ""),
    at: String(raw.createdAt ?? new Date().toISOString()),
  };
}

export function mapCompanyProfile(raw: Raw): CompanyProfile {
  return {
    name: String(raw?.name ?? ""),
    industry: String(raw?.industry ?? ""),
    website: String(raw?.website ?? ""),
    about: String(raw?.description ?? ""),
    status: mapCompanyStatus(raw?.verificationStatus),
  };
}

export function mapAptitudeTest(raw: Raw): AptitudeTest {
  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  return {
    id: String(raw.id),
    title: String(raw.title ?? ""),
    company: "",
    jobId: raw.jobId == null ? null : String(raw.jobId),
    durationMin: Number(raw.durationMin ?? 15) || 15,
    questions: questions.map((q: Raw) => ({
      id: String(q.id ?? ""),
      category: (q.category ?? "Quantitative") as AptitudeTest["questions"][number]["category"],
      text: String(q.text ?? ""),
      options: Array.isArray(q.options) ? q.options.map(String) : [],
      answer: String(q.answer ?? ""),
      ...(q.explanation ? { explanation: String(q.explanation) } : {}),
    })),
    createdOn: String(raw.createdAt ?? "").slice(0, 10),
    open: raw.open !== false,
  };
}

export function mapTestAttempt(raw: Raw): TestAttempt {
  return {
    id: String(raw.id),
    testId: String(raw.testId),
    studentName: String(raw.studentName ?? ""),
    studentKey: raw.studentId != null ? `api:${raw.studentId}` : "",
    correct: Number(raw.correct ?? 0) || 0,
    total: Number(raw.total ?? 0) || 0,
    percent: Number(raw.percent ?? 0) || 0,
    takenOn: String(raw.takenAt ?? "").slice(0, 10),
    secondsUsed: Number(raw.secondsUsed ?? 0) || 0,
  };
}

export type ApiSnapshot = {
  role: Role;
  accountKey: string;
  profile?: StudentProfile;
  company?: CompanyProfile;
  jobs?: Job[];
  applications?: Application[];
  candidates?: Candidate[];
  notifications?: AppNotification[];
  announcements?: Announcement[];
  drives?: Drive[];
  registeredDriveIds?: string[];
  savedJobIds?: string[];
  tests?: AptitudeTest[];
  attempts?: TestAttempt[];
  users?: PlatformUser[];
  companies?: CompanyRequest[];
  audit?: AuditEvent[];
  lastAts?: number | null;
  resumeId?: number | null;
  resumeFileName?: string | null;
  permissions?: Record<string, Record<string, boolean>>;
};

const safe = <T>(promise: Promise<T>, fallback: T) => promise.catch(() => fallback);

async function loadNotifications(): Promise<AppNotification[]> {
  const res = await safe(api.notifications.list("limit=50"), { unread: 0, notifications: [] });
  return (res.notifications ?? []).map(mapNotification);
}

async function loadAnnouncements(): Promise<Announcement[]> {
  const res = await safe(api.announcements.list(), { announcements: [] });
  return (res.announcements ?? []).map(mapAnnouncement);
}

async function loadDrives(role: Role): Promise<{ drives: Drive[]; registeredDriveIds: string[] }> {
  const [driveRes, fairRes] = await Promise.all([
    safe(api.placement.drives(), { drives: [] }),
    safe(api.placement.fairs(), { fairs: [] }),
  ]);
  const rawDrives = ((driveRes as Raw).drives as Raw[]) ?? [];
  const rawFairs = ((fairRes as Raw).fairs as Raw[]) ?? [];
  const drives = rawDrives.map(mapDrive);
  const fairs = rawFairs.map(mapFair);
  const registeredDriveIds: string[] = [];
  if (role === "student") {
    rawDrives.forEach((d, i) => {
      if (d?.registration) registeredDriveIds.push(drives[i]!.id);
    });
    rawFairs.forEach((f, i) => {
      if (f?.registration) registeredDriveIds.push(fairs[i]!.id);
    });
  }
  return { drives: [...drives, ...fairs], registeredDriveIds };
}

async function loadStudent(accountKey: string): Promise<ApiSnapshot> {
  const [me, jobsRes, appsRes, testsRes, attemptsRes, notifications, announcements, events, dash, latestResume, savedRes] =
    await Promise.all([
      safe(api.students.me(), { profile: null, completeness: 0 }),
      safe(api.jobs.list("limit=100&sort=match"), { jobs: [] }),
      safe(api.applications.mine(), { applications: [] }),
      safe(api.tests.list(), { tests: [] }),
      safe(api.tests.mine(), { attempts: [] }),
      loadNotifications(),
      loadAnnouncements(),
      loadDrives("student"),
      safe<Raw>(api.students.dashboard() as Promise<Raw>, {} as Raw),
      safe(api.resumes.latest(), { resume: null }),
      safe(api.jobs.saved(), { jobIds: [] }),
    ]);
  const profile = mapProfile(((me as Raw).profile as Raw) ?? {});
  profile.resumeText = latestResume.resume?.text ?? "";
  const latestAts = latestResume.resume?.atsScore;
  const rawApps = ((appsRes as Raw).applications as Raw[]) ?? [];
  const tests = (((testsRes as Raw).tests as Raw[]) ?? []).map(mapAptitudeTest);
  const attempts = (((attemptsRes as Raw).attempts as Raw[]) ?? []).map(mapTestAttempt);
  const jobs = (((jobsRes as Raw).jobs as Raw[]) ?? []).map(mapJob);
  const applications = rawApps.map(mapApplication);
  const candidates: Candidate[] = rawApps.map((a) => {
    const interview = a.interview as Raw | null;
    const status = mapApiStatus(a.status);
    return {
      id: String(a.id),
      studentKey: accountKey,
      name: profile.name,
      college: profile.college,
      branch: profile.branch,
      cgpa: profile.cgpa,
      skills: profile.skills,
      atsScore: Number(dash?.atsScore ?? 0) || 0,
      jobId: String(a.jobId),
      status,
      ...(interview
        ? {
            interviewAt: String(interview.scheduledAt ?? ""),
            interviewMode: (interview.mode ?? "online") as NonNullable<Candidate["interviewMode"]>,
            interviewLocation: String(interview.location ?? ""),
          }
        : {}),
    };
  });
  const lastAts =
    latestAts != null ? Number(latestAts) : dash?.atsScore == null ? null : Number(dash.atsScore);
  return {
    role: "student",
    accountKey,
    profile,
    jobs,
    applications,
    candidates,
    notifications,
    announcements,
    drives: events.drives,
    registeredDriveIds: events.registeredDriveIds,
    lastAts,
    resumeId: latestResume.resume?.id ?? null,
    resumeFileName: latestResume.resume?.originalName ?? null,
    savedJobIds: ((((savedRes as Raw)["jobIds"] as number[]) ?? [])).map(String),
    tests,
    attempts,
  };
}

async function loadHr(accountKey: string): Promise<ApiSnapshot> {
  const [companyRes, mineRes, testsRes, notifications, announcements, interviewsRes] = await Promise.all([
    safe(api.recruiter.company(), { company: {} }),
    safe(api.jobs.mine(), { jobs: [] }),
    safe(api.tests.list(), { tests: [] }),
    loadNotifications(),
    loadAnnouncements(),
    safe(api.applications.interviewsMine(), { interviews: [] }),
  ]);
  const rawTests = ((testsRes as Raw).tests as Raw[]) ?? [];
  const tests = rawTests.map((t) => ({
    ...mapAptitudeTest(t),
    company: mapCompanyProfile(companyRes.company).name,
  }));
  const attemptLists = await Promise.all(
    rawTests.map(async (t) => {
      const res = await safe(api.tests.attempts(Number(t.id)), { attempts: [] as Raw[] });
      return (((res as Raw).attempts as Raw[]) ?? []).map(mapTestAttempt);
    }),
  );
  const attempts = attemptLists.flat();
  const rawJobs = ((mineRes as Raw).jobs as Raw[]) ?? [];
  const jobs = rawJobs.map(mapJob);
  const applicantLists: Raw[][] = await Promise.all(
    rawJobs.map(async (j) => {
      const res = await safe(api.jobs.applicants(Number(j.id), "limit=100"), {
        applicants: [] as Raw[],
      });
      return ((res as Raw).applicants as Raw[]) ?? [];
    }),
  );
  const interviewByApp = new Map<number, Raw>();
  for (const iv of ((interviewsRes as Raw).interviews as Raw[]) ?? []) {
    if (iv.status === "scheduled") interviewByApp.set(Number(iv.applicationId), iv);
  }
  const candidates: Candidate[] = [];
  rawJobs.forEach((job, i) => {
    for (const a of applicantLists[i] ?? []) {
      const iv = interviewByApp.get(Number(a.applicationId));
      candidates.push({
        id: String(a.applicationId),
        studentKey: `api:${a.studentId}`,
        name: String(a.name ?? ""),
        college: String(a.degree ?? ""),
        branch: String(a.department ?? ""),
        cgpa: a.cgpa == null ? 0 : Number(a.cgpa),
        skills: Array.isArray(a.skills)
          ? a.skills.map(String)
          : Array.isArray(a.matchedSkills)
            ? a.matchedSkills.map(String)
            : [],
        atsScore: a.atsScore == null ? 0 : Number(a.atsScore),
        jobId: String(job.id),
        status: mapApiStatus(a.status),
        ...(iv
          ? {
              interviewAt: String(iv.scheduledAt ?? ""),
              interviewMode: (iv.mode ?? "online") as NonNullable<Candidate["interviewMode"]>,
              interviewLocation: String(iv.location ?? ""),
            }
          : {}),
      });
    }
  });
  return {
    role: "hr",
    accountKey,
    company: mapCompanyProfile(companyRes.company),
    jobs,
    candidates,
    tests,
    attempts,
    notifications,
    announcements,
  };
}

async function loadPlacement(accountKey: string): Promise<ApiSnapshot> {
  const [events, notifications, announcements, resultsRes] = await Promise.all([
    loadDrives("placement"),
    loadNotifications(),
    loadAnnouncements(),
    safe(api.placement.results(), { results: [] }),
  ]);
  const drivesWithRegs = await Promise.all(
    events.drives.map(async (d) => {
      const rawId = d.id.split(":")[1];
      if (!rawId) return d;
      const kind = d.id.startsWith("fair:") ? "fair" : "drive";
      try {
        const detail =
          kind === "fair"
            ? await api.placement.fairRegistrations(Number(rawId))
            : ((await api.placement.drive(Number(rawId))) as Raw);
        const regs = ((((detail as Raw)["registrations"] as Raw[]) ?? [])).map((r) => ({
          studentId: String(r["studentId"]),
          name: String(r["name"] ?? ""),
          attended: r["attended"] == null ? null : !!r["attended"],
        }));
        return { ...d, registrations: regs };
      } catch {
        return d;
      }
    }),
  );
  const candidates: Candidate[] = (((resultsRes as Raw).results as Raw[]) ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.studentName ?? ""),
    college: "",
    branch: String(r.department ?? ""),
    cgpa: 0,
    skills: [],
    atsScore: 0,
    jobId: "",
    status: ["selected", "offered", "joined"].includes(String(r.result)) ? "Offer" : "Rejected",
  }));
  return {
    role: "placement",
    accountKey,
    drives: drivesWithRegs,
    registeredDriveIds: [],
    candidates,
    notifications,
    announcements,
  };
}

async function loadAdmin(accountKey: string): Promise<ApiSnapshot> {
  const [usersRes, companiesRes, auditRes, jobsRes, permsRes, notifications, announcements] =
    await Promise.all([
      safe(api.admin.users("limit=100"), { users: [] as Raw[] }),
      safe(api.admin.companies(), { companies: [] as Raw[] }),
      safe(api.admin.auditLogs("limit=50"), { logs: [] as Raw[] }),
      safe(api.admin.jobs(), { jobs: [] as Raw[] }),
      safe(api.admin.permissions(), { permissions: {} as Record<string, Record<string, boolean>> }),
      loadNotifications(),
      loadAnnouncements(),
    ]);
  const users = (((usersRes as Raw).users as Raw[]) ?? []).map(mapAdminUser);
  const companies = (((companiesRes as Raw).companies as Raw[]) ?? []).map(mapAdminCompany);
  const audit = (((auditRes as Raw).logs as Raw[]) ?? []).map(mapAudit);
  const jobs = (((jobsRes as Raw).jobs as Raw[]) ?? []).map((j: Raw) => ({
    ...mapJob({ ...j, companyName: j.company }),
    deadline: day(j.deadline),
  }));
  const permissions = (permsRes as Raw)["permissions"] as Record<string, Record<string, boolean>> | undefined;
  const hasPermissions = !!permissions && Object.keys(permissions).length > 0;
  return {
    role: "admin",
    accountKey,
    users,
    companies,
    audit,
    jobs,
    notifications,
    announcements,
    ...(hasPermissions ? { permissions } : {}),
  };
}

/** Load the state slice for the signed-in API user. */
export async function loadApiState(user: ApiUser): Promise<ApiSnapshot> {
  const accountKey = `api:${user.id}`;
  switch (user.role) {
    case "student":
      return loadStudent(accountKey);
    case "hr":
      return loadHr(accountKey);
    case "placement":
      return loadPlacement(accountKey);
    case "admin":
      return loadAdmin(accountKey);
    default:
      // Unknown roles still get a signed-in shell with no extra data.
      return {
        role: user.role,
        accountKey,
        notifications: await loadNotifications(),
        announcements: await loadAnnouncements(),
      };
  }
}
