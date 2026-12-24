// Client-side prototype store (persisted to localStorage).
// Every mutation here maps to a future API call — see the comments.
import { useMemo, useSyncExternalStore } from "react";
import {
  blankProfile,
  DEMO_STUDENT_KEY,
  demoAnnouncements,
  demoApplications,
  demoAttempts,
  demoAudit,
  demoCandidates,
  demoCompanies,
  demoCompany,
  demoDrives,
  demoJobs,
  demoNotifications,
  demoProfile,
  demoTests,
  demoUsers,
} from "./demo-data";
import type {
  Account,
  Announcement,
  Application,
  ApplicationStatus,
  AppNotification,
  AptitudeTest,
  AuditEvent,
  Candidate,
  CompanyProfile,
  CompanyRequest,
  Drive,
  Job,
  JobStatus,
  PlatformUser,
  Role,
  StudentProfile,
  TestAttempt,
} from "./types";
import { analyzeResume } from "./ats";
import { scoreAttempt } from "./aptitude";
import { rankApplicants } from "./agents/ranking-agent";
import { toast } from "sonner";
import { api } from "./api-client";
import { isApiMode } from "./data-mode";
import { loadApiState, mapFrontStatus, profileToApiPayload } from "./api-adapter";

export interface AppState {
  role: Role | null;
  profile: StudentProfile;
  applications: Application[];
  candidates: Candidate[];
  notifications: AppNotification[];
  drives: Drive[];
  users: PlatformUser[];
  companies: CompanyRequest[];
  permissions: Record<Role, Record<string, boolean>>;
  jobs: Job[];
  savedJobIds: string[];
  registeredDriveIds: string[];
  announcements: Announcement[];
  audit: AuditEvent[];
  company: CompanyProfile;
  lastAts: number | null;
  tests: AptitudeTest[];
  attempts: TestAttempt[];
  /** locally registered accounts (prototype auth) */
  accounts: Account[];
  /** name of the latest resume stored on the API (API mode only) */
  resumeFileName: string | null;
  /** id of the latest resume stored on the API (API mode only) */
  resumeId: number | null;
  /** key of the signed-in account, or `demo:<role>` */
  accountKey: string | null;
  demo: boolean;
  /** per-account personal data, saved when someone signs out or switches */
  slices: Record<string, Personal>;
  /** true once localStorage has been read on the client */
  hydrated: boolean;
}

/** Data that belongs to one signed-in person (student profile, HR company…). */
export type Personal = Pick<
  AppState,
  "profile" | "applications" | "savedJobIds" | "registeredDriveIds" | "lastAts" | "company"
>;

const KEY = "helix-state-v4";
const SESSION_KEY = "helix-session-v1";

const initial: AppState = {
  role: null,
  profile: demoProfile,
  applications: demoApplications,
  candidates: demoCandidates,
  notifications: demoNotifications,
  drives: demoDrives,
  users: demoUsers,
  companies: demoCompanies,
  jobs: demoJobs,
  savedJobIds: [],
  registeredDriveIds: [],
  announcements: demoAnnouncements,
  audit: demoAudit,
  company: demoCompany,
  lastAts: 81,
  tests: demoTests,
  attempts: demoAttempts,
  accounts: [],
  resumeFileName: null,
  resumeId: null,
  accountKey: null,
  demo: false,
  slices: {},
  hydrated: false,
  permissions: {
    student: {
      "Apply to jobs": true,
      "Upload resume": true,
      "View analytics": false,
      "Manage users": false,
    },
    hr: {
      "Apply to jobs": false,
      "Post vacancies": true,
      "View analytics": true,
      "Manage users": false,
    },
    placement: {
      "Create drives": true,
      "Export reports": true,
      "View analytics": true,
      "Manage users": false,
    },
    admin: {
      "Manage users": true,
      "Approve companies": true,
      "View analytics": true,
      "Edit permissions": true,
    },
  },
};

let state: AppState = initial;
const listeners = new Set<() => void>();

const SESSION_FIELDS = ["role", "accountKey", "demo"];
const PERSONAL_FIELDS = [
  "profile",
  "applications",
  "savedJobIds",
  "registeredDriveIds",
  "lastAts",
  "company",
];

/** Shared "platform database" + every account's saved personal data. Never the login or the active person's own copy. */
function persistable(s: AppState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "hydrated" || SESSION_FIELDS.includes(k) || PERSONAL_FIELDS.includes(k)) continue;
    out[k] = v;
  }
  out["slices"] = s.accountKey ? { ...s.slices, [s.accountKey]: personalOf(s) } : s.slices;
  return out;
}

function emit() {
  if (typeof window !== "undefined" && !isApiMode()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(persistable(state)));
    } catch {
      /* storage full or blocked — the app keeps working in memory */
    }
    try {
      // Who is signed in is per TAB, so two tabs can be two different people.
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ role: state.role, accountKey: state.accountKey, demo: state.demo }),
      );
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((l) => l());
}

let syncing = false;
/** Another tab saved: take its shared data, keep this tab's login and own personal data. */
function onStorage(e: StorageEvent) {
  if (e.key !== KEY || !e.newValue) return;
  try {
    const incoming = JSON.parse(e.newValue) as Partial<AppState>;
    const slices = {
      ...(incoming.slices ?? {}),
      ...(state.accountKey ? { [state.accountKey]: personalOf(state) } : {}),
    };
    state = { ...state, ...incoming, slices };
    listeners.forEach((l) => l());
  } catch {
    /* ignore corrupt data */
  }
}

let apiBootstrapped = false;
let profileSaveTimer: ReturnType<typeof setTimeout> | null = null;
let companySaveTimer: ReturnType<typeof setTimeout> | null = null;

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Request failed";
}

/** Reload the signed-in API user's data into the store. */
export async function refreshFromApi(): Promise<void> {
  if (!isApiMode()) return;
  try {
    const session = await api.auth.me();
    const snapshot = await loadApiState(session.user);
    set({ ...snapshot, demo: false, hydrated: true });
  } catch {
    set({ role: null, accountKey: null, demo: false, hydrated: true });
  }
}

/** Sign in through the API, load the workspace data, and return the user role. */
export async function apiSignIn(email: string, password: string): Promise<Role> {
  await api.auth.login(email, password);
  const session = await api.auth.me();
  const snapshot = await loadApiState(session.user);
  set({ ...snapshot, demo: false, hydrated: true });
  return session.user.role;
}

export async function apiRegister(payload: Record<string, unknown>) {
  return api.auth.register(payload);
}

function apiMutate(task: () => Promise<unknown>) {
  // Capture the state before the caller's optimistic update. On failure we
  // restore this snapshot so a dead server cannot leave stale state and the
  // session is never cleared by a failed refresh.
  const prev = state;
  void task()
    .then(() => refreshFromApi())
    .catch((e) => {
      toast.error(errorMessage(e));
      set(prev);
    });
}

function scheduleProfileSave() {
  if (profileSaveTimer) clearTimeout(profileSaveTimer);
  profileSaveTimer = setTimeout(() => {
    profileSaveTimer = null;
    if (getState().role !== "student") return;
    void api.students
      .updateMe(profileToApiPayload(getState().profile))
      .catch((e) => toast.error(errorMessage(e)));
  }, 600);
}

function scheduleCompanySave() {
  if (companySaveTimer) clearTimeout(companySaveTimer);
  companySaveTimer = setTimeout(() => {
    companySaveTimer = null;
    if (getState().role !== "hr") return;
    const c = getState().company;
    void api.recruiter
      .updateCompany({
        name: c.name,
        industry: c.industry,
        website: c.website,
        description: c.about,
      })
      .then(() => refreshFromApi())
      .catch((e) => toast.error(errorMessage(e)));
  }, 600);
}

export function hydrateStore() {
  if (isApiMode()) {
    state = {
      ...initial,
      role: null,
      profile: blankProfile("", ""),
      applications: [],
      candidates: [],
      notifications: [],
      drives: [],
      users: [],
      companies: [],
      jobs: [],
      savedJobIds: [],
      registeredDriveIds: [],
      announcements: [],
      audit: [],
      company: { name: "", industry: "", website: "", about: "", status: "Pending" },
      lastAts: null,
      tests: [],
      attempts: [],
      accounts: [],
      resumeFileName: null,
      resumeId: null,
      accountKey: null,
      demo: false,
      slices: {},
      hydrated: false,
    };
    listeners.forEach((l) => l());
    if (!apiBootstrapped) {
      apiBootstrapped = true;
      void refreshFromApi();
    }
    return;
  }
  let parsed: Partial<AppState> = {};
  let session: { role?: Role | null; accountKey?: string | null; demo?: boolean } = {};
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    /* ignore corrupt storage */
  }
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) session = JSON.parse(raw);
  } catch {
    /* ignore */
  }
  let next: AppState = { ...initial, ...parsed, hydrated: true };
  const key = session.accountKey ?? null;
  const role = session.role ?? null;
  if (
    key &&
    role &&
    (key.startsWith("demo:") || next.accounts.some((a) => `acct:${a.id}` === key))
  ) {
    const mine = next.slices[key] ?? (key.startsWith("demo:") ? demoPersonal() : freshPersonal());
    next = { ...next, role, accountKey: key, demo: !!session.demo, ...mine };
  }
  state = next;
  if (!syncing && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
    syncing = true;
  }
  listeners.forEach((l) => l());
}

/** Restore the seeded demo records; keeps registered accounts, their data and the current session. */
export function resetDemo() {
  const keep = {
    accounts: state.accounts,
    role: state.role,
    accountKey: state.accountKey,
    demo: state.demo,
    slices: Object.fromEntries(
      Object.entries(state.slices).filter(([k]) => !k.startsWith("demo:")),
    ),
  };
  const registered = state.accounts.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    role: a.role,
    active: true,
    joined: a.createdAt.slice(0, 10),
  }));
  state = { ...initial, ...keep, users: [...registered, ...demoUsers], hydrated: true };
  emit();
}

export function getState(): AppState {
  return state;
}

export function getJobs(): Job[] {
  return state.jobs;
}

function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  emit();
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
    () => selector(initial),
  );
}

const uid = () => Math.random().toString(36).slice(2, 9);
const notify = (n: Omit<AppNotification, "id" | "at" | "read">) =>
  ({ ...n, id: uid(), at: new Date().toISOString(), read: false }) as AppNotification;
const personalOf = (s: AppState): Personal => ({
  profile: s.profile,
  applications: s.applications,
  savedJobIds: s.savedJobIds,
  registeredDriveIds: s.registeredDriveIds,
  lastAts: s.lastAts,
  company: s.company,
});
const freshPersonal = (): Personal => ({
  profile: blankProfile("", ""),
  applications: [],
  savedJobIds: [],
  registeredDriveIds: [],
  lastAts: null,
  company: { name: "", industry: "", website: "", about: "", status: "Pending" },
});
const demoPersonal = (): Personal => ({
  profile: demoProfile,
  applications: demoApplications,
  savedJobIds: [],
  registeredDriveIds: [],
  lastAts: 81,
  company: demoCompany,
});

/** Save the outgoing person's data and load the incoming one's. */
function switchSession(
  s: AppState,
  key: string | null,
  role: Role | null,
  demo: boolean,
  seed?: Partial<Personal>,
): Partial<AppState> {
  const slices = s.accountKey ? { ...s.slices, [s.accountKey]: personalOf(s) } : s.slices;
  const incoming = key ? slices[key] : undefined;
  const base =
    incoming ?? (key?.startsWith("demo:") ? demoPersonal() : { ...freshPersonal(), ...seed });
  return { slices, accountKey: key, role, demo, ...base };
}
const audit = (actor: string, action: string): AuditEvent => ({
  id: uid(),
  actor,
  action,
  at: new Date().toISOString(),
});
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "??";

const STATUS_FLOW: Record<ApplicationStatus, ApplicationStatus[]> = {
  Applied: ["Screening", "Shortlisted", "Rejected"],
  Screening: ["Shortlisted", "Rejected"],
  Shortlisted: ["Interview", "Offer", "Rejected"],
  Interview: ["Offer", "Rejected", "Shortlisted"],
  Offer: [],
  Rejected: [],
};

const todayISO = () => new Date().toISOString().slice(0, 10);

export const actions = {
  // ── session ── POST /api/auth/login · /register (prototype: local accounts)
  signInDemo: (role: Role) => set((s) => switchSession(s, `demo:${role}`, role, true)),
  signInAccount: (a: Account) => set((s) => switchSession(s, `acct:${a.id}`, a.role, false)),
  registerAccount: (a: Account, seed?: { company?: CompanyProfile }): boolean => {
    if (state.accounts.some((x) => x.email === a.email)) return false;
    set((s) => ({
      ...switchSession(s, `acct:${a.id}`, a.role, false, {
        profile: blankProfile(a.name, a.email),
        ...(seed?.company ? { company: seed.company } : {}),
      }),
      accounts: [...s.accounts, a],
      users: [
        { id: a.id, name: a.name, email: a.email, role: a.role, active: true, joined: todayISO() },
        ...s.users,
      ],
      companies: seed?.company
        ? [
            {
              id: uid(),
              name: seed.company.name,
              industry: seed.company.industry,
              contact: a.email,
              status: "Pending" as const,
            },
            ...s.companies,
          ]
        : s.companies,
      notifications: seed?.company
        ? [
            notify({
              title: "Company awaiting approval",
              body: `${seed.company.name} requested HR access.`,
              kind: "system",
              to: "role:admin",
            }),
            ...s.notifications,
          ]
        : s.notifications,
    }));
    return true;
  },
  signOut: () => {
    if (isApiMode()) {
      void api.auth
        .logout()
        .catch(() => undefined)
        .finally(() => set((s) => ({ ...switchSession(s, null, null, false) })));
      return;
    }
    set((s) => ({ ...switchSession(s, null, null, false) }));
  },

  // ── student ── POST /api/applications
  apply: (jobId: string, note: string, jobTitle: string) => {
    if (isApiMode()) {
      if (getState().applications.some((a) => a.jobId === jobId)) return;
      const job = getState().jobs.find((j) => j.id === jobId);
      if (!job || job.status !== "open") return;
      apiMutate(() =>
        api.applications.apply({
          jobId: Number(jobId),
          ...(note.trim() ? { coverNote: note.trim() } : {}),
        }),
      );
      return;
    }
    set((s) => {
      if (s.applications.some((a) => a.jobId === jobId)) return {};
      const job = s.jobs.find((j) => j.id === jobId);
      if (!job || job.status !== "open") return {};
      const ats =
        s.lastAts ?? analyzeResume(s.profile.resumeText || s.profile.headline, job.skills).total;
      const key = s.accountKey ?? "demo:student";
      const candidate: Candidate = {
        id: uid(),
        studentKey: key,
        name: s.profile.name,
        college: s.profile.college,
        branch: s.profile.branch,
        cgpa: s.profile.cgpa,
        skills: s.profile.skills,
        atsScore: ats,
        jobId,
        status: "Applied",
      };
      return {
        applications: [
          { id: uid(), jobId, appliedOn: todayISO(), status: "Applied", note },
          ...s.applications,
        ],
        candidates: [
          candidate,
          ...s.candidates.filter((c) => !(c.studentKey === key && c.jobId === jobId)),
        ],
        notifications: [
          notify({
            title: "Application sent",
            body: `You applied to ${jobTitle}.`,
            kind: "status",
            to: key,
          }),
          notify({
            title: "New applicant",
            body: `${s.profile.name} applied to ${job.title}.`,
            kind: "status",
            to: "role:hr",
          }),
          ...s.notifications,
        ],
      };
    });
  },
  withdraw: (id: string) => {
    if (isApiMode()) {
      const app = getState().applications.find((a) => a.id === id);
      if (!app) return;
      const key = getState().accountKey ?? "demo:student";
      apiMutate(() => api.applications.withdraw(Number(id)));
      set((s) => ({
        applications: s.applications.filter((a) => a.id !== id),
        candidates: s.candidates.filter((c) => !(c.studentKey === key && c.jobId === app.jobId)),
      }));
      return;
    }
    set((s) => {
      const app = s.applications.find((a) => a.id === id);
      const key = s.accountKey ?? "demo:student";
      return {
        applications: s.applications.filter((a) => a.id !== id),
        candidates: app
          ? s.candidates.filter((c) => !(c.studentKey === key && c.jobId === app.jobId))
          : s.candidates,
      };
    });
  },
  toggleSaveJob: (jobId: string) => {
    if (isApiMode()) {
      const cur = getState().savedJobIds.includes(jobId);
      if (cur) apiMutate(() => api.jobs.unsave(Number(jobId)));
      else apiMutate(() => api.jobs.save(Number(jobId)));
      set((s) => ({
        savedJobIds: s.savedJobIds.includes(jobId)
          ? s.savedJobIds.filter((id) => id !== jobId)
          : [...s.savedJobIds, jobId],
      }));
      return;
    }
    set((s) => ({
      savedJobIds: s.savedJobIds.includes(jobId)
        ? s.savedJobIds.filter((id) => id !== jobId)
        : [...s.savedJobIds, jobId],
    }));
  },
  // PUT /api/profile
  updateProfile: (p: Partial<StudentProfile>) => {
    if (isApiMode()) {
      set((s) => ({ profile: { ...s.profile, ...p } }));
      scheduleProfileSave();
      return;
    }
    set((s) => ({ profile: { ...s.profile, ...p } }));
  },
  setLastAts: (score: number, resumeText?: string) =>
    set((s) => ({
      lastAts: score,
      profile: resumeText !== undefined ? { ...s.profile, resumeText } : s.profile,
    })),
  setResumeFileName: (name: string | null) => set({ resumeFileName: name }),
  confirmSkills: (skills: string[]) => {
    if (isApiMode()) {
      set((s) => ({
        profile: { ...s.profile, skills: [...new Set([...s.profile.skills, ...skills])] },
      }));
      scheduleProfileSave();
      return;
    }
    set((s) => ({
      profile: { ...s.profile, skills: [...new Set([...s.profile.skills, ...skills])] },
    }));
  },
  setSkills: (skills: string[]) => {
    if (isApiMode()) {
      set((s) => ({ profile: { ...s.profile, skills: [...new Set(skills)] } }));
      scheduleProfileSave();
      return;
    }
    set((s) => ({ profile: { ...s.profile, skills: [...new Set(skills)] } }));
  },

  // ── notifications
  markRead: (id: string) => {
    if (isApiMode()) {
      apiMutate(() => api.notifications.read(Number(id)));
      set((s) => ({
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
      return;
    }
    set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  },
  markAllRead: (ids?: string[]) => {
    if (isApiMode()) {
      apiMutate(() => api.notifications.readAll());
      set((s) => ({
        notifications: s.notifications.map((n) =>
          !ids || ids.includes(n.id) ? { ...n, read: true } : n,
        ),
      }));
      return;
    }
    set((s) => ({
      notifications: s.notifications.map((n) =>
        !ids || ids.includes(n.id) ? { ...n, read: true } : n,
      ),
    }));
  },
  removeNotification: (id: string) => {
    if (isApiMode()) {
      // The API keeps notifications; dismissing marks them read.
      apiMutate(() => api.notifications.read(Number(id)));
      return;
    }
    set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) }));
  },

  // ── HR ── PATCH /api/candidates/:id
  setCandidateStatus: (id: string, status: ApplicationStatus) => {
    if (isApiMode()) {
      const mapped = mapFrontStatus(status);
      if (!mapped) return;
      const c = getState().candidates.find((x) => x.id === id);
      if (c && !STATUS_FLOW[c.status].includes(status)) return;
      apiMutate(() => api.applications.setStatus(Number(id), mapped));
      set((s) => ({
        candidates: s.candidates.map((x) => (x.id === id ? { ...x, status } : x)),
      }));
      return;
    }
    set((s) => {
      const c = s.candidates.find((x) => x.id === id);
      if (!c || !STATUS_FLOW[c.status].includes(status)) return {};
      const job = s.jobs.find((j) => j.id === c.jobId);
      return {
        candidates: s.candidates.map((x) => (x.id === id ? { ...x, status } : x)),
        notifications: [
          ...(c.studentKey
            ? [
                notify({
                  title: `${job?.title ?? "Application"}: ${status}`,
                  body: `${job?.company ?? "The company"} moved your application to ${status}.`,
                  kind: "status" as const,
                  to: c.studentKey,
                }),
              ]
            : []),
          ...s.notifications,
        ],
        audit: [audit(s.company.name || "HR", `Set ${c.name} to ${status}`), ...s.audit],
      };
    });
  },
  scheduleInterview: (
    id: string,
    when: string,
    mode: Candidate["interviewMode"] = "online",
    location = "",
  ) => {
    if (isApiMode()) {
      apiMutate(() =>
        api.applications.scheduleInterview(Number(id), {
          scheduledAt: new Date(when).toISOString(),
          mode: mode ?? "online",
          ...(location ? { location } : {}),
        }),
      );
      set((s) => ({
        candidates: s.candidates.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Interview",
                interviewAt: when,
                interviewMode: mode,
                interviewLocation: location,
              }
            : x,
        ),
      }));
      return;
    }
    set((s) => {
      const c = s.candidates.find((x) => x.id === id);
      if (!c) return {};
      const job = s.jobs.find((j) => j.id === c.jobId);
      return {
        candidates: s.candidates.map((x) =>
          x.id === id
            ? {
                ...x,
                status: "Interview",
                interviewAt: when,
                interviewMode: mode,
                interviewLocation: location,
              }
            : x,
        ),
        notifications: [
          ...(c.studentKey
            ? [
                notify({
                  title: "Interview scheduled",
                  body: `${job?.company ?? ""} — ${new Date(when).toLocaleString()} (${mode}${location ? `, ${location}` : ""})`,
                  kind: "interview" as const,
                  to: c.studentKey,
                }),
              ]
            : []),
          ...s.notifications,
        ],
        audit: [audit(s.company.name || "HR", `Scheduled interview for ${c.name}`), ...s.audit],
      };
    });
  },
  cancelInterview: (id: string) => {
    if (isApiMode()) {
      apiMutate(() => api.applications.setStatus(Number(id), "Shortlisted"));
      set((s) => ({
        candidates: s.candidates.map((x) => {
          if (x.id !== id) return x;
          const { interviewAt: _a, interviewMode: _m, interviewLocation: _l, ...rest } = x;
          void _a;
          void _m;
          void _l;
          return { ...rest, status: "Shortlisted" as const };
        }),
      }));
      return;
    }
    set((s) => ({
      candidates: s.candidates.map((x) => {
        if (x.id !== id) return x;
        const { interviewAt: _a, interviewMode: _m, interviewLocation: _l, ...rest } = x;
        void _a;
        void _m;
        void _l;
        return { ...rest, status: "Shortlisted" as const };
      }),
    }));
  },
  postJob: (job: Omit<Job, "id" | "postedDaysAgo" | "logo" | "company" | "status">) => {
    if (isApiMode()) {
      if (!job.deadline) {
        toast.error("Set an application deadline before posting.");
        return;
      }
      const company = getState().company;
      const status =
        getState().companies.find((c) => c.name === company.name)?.status ?? company.status;
      if (status !== "Approved") {
        toast.error("Your company must be approved before posting.");
        return;
      }
      apiMutate(() =>
        api.jobs.create({
          title: job.title,
          description: job.description,
          jobType: job.type === "Internship" ? "internship" : "job",
          location: job.location,
          minCgpa: job.minCgpa ?? undefined,
          eligibleYears: job.eligibleYears,
          requiredSkills: job.skills,
          deadline: job.deadline,
        }),
      );
      return;
    }
    set((s) => {
      const status = s.companies.find((c) => c.name === s.company.name)?.status ?? s.company.status;
      if (status !== "Approved") return {};
      const posted: Job = {
        ...job,
        id: uid(),
        company: s.company.name,
        logo: initials(s.company.name),
        postedDaysAgo: 0,
        status: "open",
      };
      return {
        jobs: [posted, ...s.jobs],
        notifications: [
          notify({
            title: "New vacancy",
            body: `${posted.title} at ${posted.company}`,
            kind: "match",
            to: "role:student",
          }),
          ...s.notifications,
        ],
        audit: [audit(s.company.name, `Posted “${posted.title}”`), ...s.audit],
      };
    });
  },
  updateJob: (id: string, patch: Partial<Job>) => {
    if (isApiMode()) {
      const cur = getState().jobs.find((j) => j.id === id);
      if (!cur) return;
      const merged = { ...cur, ...patch };
      apiMutate(() =>
        api.jobs.update(Number(id), {
          title: merged.title,
          description: merged.description,
          jobType: merged.type === "Internship" ? "internship" : "job",
          location: merged.location,
          minCgpa: merged.minCgpa ?? undefined,
          eligibleYears: merged.eligibleYears,
          requiredSkills: merged.skills,
          deadline: merged.deadline,
        }),
      );
      set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));
      return;
    }
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));
  },
  setJobStatus: (id: string, status: JobStatus) => {
    if (isApiMode()) {
      apiMutate(() =>
        status === "closed" ? api.jobs.close(Number(id)) : api.jobs.reopen(Number(id)),
      );
      set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, status } : j)) }));
      return;
    }
    set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, status } : j)) }));
  },
  updateCompany: (p: Partial<CompanyProfile>) => {
    if (isApiMode()) {
      set((s) => ({ company: { ...s.company, ...p } }));
      scheduleCompanySave();
      return;
    }
    set((s) => ({ company: { ...s.company, ...p } }));
  },
  // aptitude tests
  createTest: (t: Omit<AptitudeTest, "id" | "createdOn" | "company" | "open">) => {
    if (isApiMode()) {
      const company = getState().company;
      const status =
        getState().companies.find((c) => c.name === company.name)?.status ?? company.status;
      if (status !== "Approved") {
        toast.error("Your company must be approved before creating tests.");
        return;
      }
      apiMutate(() =>
        api.tests.create({
          title: t.title,
          jobId: t.jobId ? Number(t.jobId) : undefined,
          durationMin: t.durationMin,
          questions: t.questions,
        }),
      );
      return;
    }
    set((s) => ({
      tests: [
        { ...t, id: uid(), createdOn: todayISO(), company: s.company.name, open: true },
        ...s.tests,
      ],
      notifications: [
        notify({
          title: "New aptitude test",
          body: `${s.company.name}: ${t.title}`,
          kind: "system",
          to: "role:student",
        }),
        ...s.notifications,
      ],
      audit: [audit(s.company.name, `Created test “${t.title}”`), ...s.audit],
    }));
  },
  toggleTest: (id: string) => {
    if (isApiMode()) {
      const cur = getState().tests.find((t) => t.id === id);
      if (!cur) return;
      apiMutate(() => api.tests.toggle(Number(id), !cur.open));
      set((s) => ({ tests: s.tests.map((t) => (t.id === id ? { ...t, open: !t.open } : t)) }));
      return;
    }
    set((s) => ({ tests: s.tests.map((t) => (t.id === id ? { ...t, open: !t.open } : t)) }));
  },
  submitAttempt: async (a: { testId: string; answers: Record<string, string>; secondsUsed: number }) => {
    if (isApiMode()) {
      const key = getState().accountKey ?? "demo:student";
      const test = getState().tests.find((t) => t.id === a.testId);
      const applyAttempt = (att: { id: number | string; correct: number; total: number; percent: number }) => {
        const score = { correct: att.correct, total: att.total, percent: att.percent };
        set((s) => ({
          attempts: [
            {
              id: String(att.id),
              testId: a.testId,
              correct: score.correct,
              total: score.total,
              percent: score.percent,
              secondsUsed: a.secondsUsed,
              takenOn: todayISO(),
              studentName: s.profile.name,
              studentKey: key,
            },
            ...s.attempts.filter((x) => !(x.testId === a.testId && x.studentKey === key)),
          ],
          notifications: [
            notify({
              title: "Test result",
              body: `${s.profile.name} scored ${score.percent}% on ${test?.title ?? "a test"}.`,
              kind: "status",
              to: "role:hr",
            }),
            ...s.notifications,
          ],
        }));
        return score;
      };
      try {
        const res = await api.tests.submit(Number(a.testId), {
          answers: a.answers ?? {},
          secondsUsed: a.secondsUsed,
        });
        const att = (res as { attempt: { id: number; correct: number; total: number; percent: number } }).attempt;
        return applyAttempt(att);
      } catch (e) {
        // A duplicate (409) means an attempt already exists: load and show it.
        if ((e as { status?: number })?.status === 409) {
          try {
            const list = await api.tests.attempts(Number(a.testId));
            const att = (list as { attempts: { id: number; correct: number; total: number; percent: number }[] }).attempts?.[0];
            if (att) {
              const score = { correct: att.correct, total: att.total, percent: att.percent };
              set((s) => ({
                attempts: [
                  {
                    id: String(att.id),
                    testId: a.testId,
                    correct: score.correct,
                    total: score.total,
                    percent: score.percent,
                    secondsUsed: a.secondsUsed,
                    takenOn: todayISO(),
                    studentName: s.profile.name,
                    studentKey: key,
                  },
                  ...s.attempts.filter((x) => !(x.testId === a.testId && x.studentKey === key)),
                ],
              }));
              return score;
            }
          } catch {
            /* fall through */
          }
        }
        toast.error(errorMessage(e));
        return null;
      }
    }
    const key = getState().accountKey ?? "demo:student";
    if (getState().attempts.some((x) => x.testId === a.testId && x.studentKey === key)) return null;
    const test = getState().tests.find((t) => t.id === a.testId);
    const r = test ? scoreAttempt(test.questions, a.answers ?? {}) : { correct: 0, total: 0, percent: 0 };
    set((s) => ({
      attempts: [
        {
          id: uid(),
          testId: a.testId,
          correct: r.correct,
          total: r.total,
          percent: r.percent,
          secondsUsed: a.secondsUsed,
          takenOn: todayISO(),
          studentName: s.profile.name,
          studentKey: key,
        },
        ...s.attempts,
      ],
      notifications: [
        notify({
          title: "Test result",
          body: `${s.profile.name} scored ${r.percent}% on ${test?.title ?? "a test"}.`,
          kind: "status",
          to: "role:hr",
        }),
        ...s.notifications,
      ],
    }));
    return r;
  },

  // ── placement cell
  addDrive: (d: Omit<Drive, "id" | "registered" | "attended">) => {
    if (isApiMode()) {
      const iso = new Date(`${d.date}T09:00:00`).toISOString();
      if (d.kind === "Job Fair") {
        apiMutate(() =>
          api.placement.createFair({
            title: d.title,
            description: d.description,
            venue: d.venue,
            date: iso,
          }),
        );
      } else {
        apiMutate(() =>
          api.placement.createDrive({
            title: d.title,
            description: d.description,
            venue: d.venue,
            date: iso,
            minCgpa: d.minCgpa ?? undefined,
          }),
        );
      }
      return;
    }
    set((s) => ({
      drives: [{ ...d, id: uid(), registered: 0, attended: 0 }, ...s.drives],
      announcements: [
        {
          id: uid(),
          title: `${d.kind} announced: ${d.title}`,
          body: `${d.company} · ${d.venue} · ${d.date}`,
          from: "Placement Cell",
          at: new Date().toISOString(),
        },
        ...s.announcements,
      ],
      notifications: [
        notify({
          title: `New ${d.kind.toLowerCase()}`,
          body: `${d.title} on ${d.date} at ${d.venue}`,
          kind: "drive",
          to: "role:student",
        }),
        ...s.notifications,
      ],
      audit: [audit("Placement Cell", `Created ${d.kind.toLowerCase()} “${d.title}”`), ...s.audit],
    }));
  },
  markAttendance: (id: string, studentId: string, attended: boolean) => {
    if (isApiMode()) {
      const [kind, rawId] = id.split(":");
      const n = Number(rawId);
      if (!Number.isFinite(n)) return;
      const call =
        kind === "fair"
          ? api.placement.updateFairAttendance(n, Number(studentId), attended)
          : api.placement.updateDriveAttendance(n, Number(studentId), attended);
      apiMutate(() => call);
      set((s) => ({
        drives: s.drives.map((d) => {
          if (d.id !== id) return d;
          const regs = (d.registrations ?? []).map((r) =>
            r.studentId === studentId ? { ...r, attended } : r,
          );
          const attendedCount = regs.filter((r) => r.attended === true).length;
          return { ...d, registrations: regs, attended: attendedCount };
        }),
      }));
      return;
    }
    // demo mode: no per-student records; keep aggregate untouched
  },
  registerDrive: (id: string) => {
    if (isApiMode()) {
      const [kind, rawId] = id.split(":");
      const n = Number(rawId);
      const d = getState().drives.find((x) => x.id === id);
      if (d && (getState().registeredDriveIds.includes(id) || d.registered >= d.capacity)) return;
      apiMutate(() =>
        kind === "fair" ? api.placement.registerFair(n) : api.placement.registerDrive(n),
      );
      set((s) => {
        if (s.registeredDriveIds.includes(id)) return {};
        const drv = s.drives.find((x) => x.id === id);
        if (!drv || drv.registered >= drv.capacity) return {};
        return {
          registeredDriveIds: [...s.registeredDriveIds, id],
          drives: s.drives.map((x) => (x.id === id ? { ...x, registered: x.registered + 1 } : x)),
        };
      });
      return;
    }
    set((s) => {
      const d = s.drives.find((x) => x.id === id);
      if (!d || s.registeredDriveIds.includes(id) || d.registered >= d.capacity) return {};
      const key = s.accountKey ?? "demo:student";
      return {
        registeredDriveIds: [...s.registeredDriveIds, id],
        drives: s.drives.map((x) => (x.id === id ? { ...x, registered: x.registered + 1 } : x)),
        notifications: [
          notify({ title: "Registered", body: `${d.title} — you're in.`, kind: "drive", to: key }),
          ...s.notifications,
        ],
      };
    });
  },
  unregisterDrive: (id: string) => {
    if (isApiMode()) {
      const [kind, rawId] = id.split(":");
      const n = Number(rawId);
      if (!getState().registeredDriveIds.includes(id)) return;
      apiMutate(() =>
        kind === "fair" ? api.placement.unregisterFair(n) : api.placement.unregisterDrive(n),
      );
      set((s) =>
        s.registeredDriveIds.includes(id)
          ? {
              registeredDriveIds: s.registeredDriveIds.filter((x) => x !== id),
              drives: s.drives.map((x) =>
                x.id === id ? { ...x, registered: Math.max(0, x.registered - 1) } : x,
              ),
            }
          : {},
      );
      return;
    }
    set((s) =>
      s.registeredDriveIds.includes(id)
        ? {
            registeredDriveIds: s.registeredDriveIds.filter((x) => x !== id),
            drives: s.drives.map((x) =>
              x.id === id ? { ...x, registered: Math.max(0, x.registered - 1) } : x,
            ),
          }
        : {},
    );
  },
  addAnnouncement: (title: string, body: string, from: string) => {
    if (isApiMode()) {
      apiMutate(() => api.announcements.create({ title, body, audience: "all" }));
      return;
    }
    set((s) => ({
      announcements: [
        { id: uid(), title, body, from, at: new Date().toISOString() },
        ...s.announcements,
      ],
      notifications: [
        notify({ title, body, kind: "system", to: "role:student" }),
        ...s.notifications,
      ],
    }));
  },

  // ── admin ── /api/admin/*
  setUserRole: (id: string, role: Role) => {
    if (isApiMode()) {
      if (role === "hr") {
        toast.error("Recruiter accounts are tied to a company and cannot change role.");
        return;
      }
      const u = getState().users.find((x) => x.id === id);
      if (
        u?.role === "admin" &&
        role !== "admin" &&
        getState().users.filter((x) => x.role === "admin" && x.active).length <= 1
      ) {
        toast.error("Cannot remove the last admin.");
        return;
      }
      apiMutate(() => api.admin.setUserRole(Number(id), role));
      return;
    }
    set((s) => {
      const u = s.users.find((x) => x.id === id);
      if (
        u?.role === "admin" &&
        role !== "admin" &&
        s.users.filter((x) => x.role === "admin" && x.active).length <= 1
      )
        return {};
      return {
        users: s.users.map((x) => (x.id === id ? { ...x, role } : x)),
        audit: [audit("Admin", `Set ${u?.name ?? id} role to ${role}`), ...s.audit],
      };
    });
  },
  toggleUser: (id: string) => {
    if (isApiMode()) {
      const u = getState().users.find((x) => x.id === id);
      if (!u) return;
      if (
        u.role === "admin" &&
        u.active &&
        getState().users.filter((x) => x.role === "admin" && x.active).length <= 1
      ) {
        toast.error("Cannot suspend the last admin.");
        return;
      }
      apiMutate(() => api.admin.setUserStatus(Number(id), u.active ? "suspended" : "active"));
      set((s) => ({
        users: s.users.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
      }));
      return;
    }
    set((s) => {
      const u = s.users.find((x) => x.id === id);
      if (
        u?.role === "admin" &&
        u.active &&
        s.users.filter((x) => x.role === "admin" && x.active).length <= 1
      )
        return {};
      return {
        users: s.users.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
        audit: [
          audit("Admin", `${u?.active ? "Suspended" : "Reactivated"} ${u?.name ?? id}`),
          ...s.audit,
        ],
      };
    });
  },
  addUser: (name: string, email: string, role: Role) => {
    if (isApiMode()) {
      if (role === "hr") {
        toast.error("Recruiter accounts are created through company registration.");
        return;
      }
      const password = `Helix${Math.random().toString(36).slice(2, 8)}9a`;
      void api.admin
        .createUser({ name, email: email.trim().toLowerCase(), password, role })
        .then(() => {
          toast.success(`Account created. Temporary password: ${password}`);
          return refreshFromApi();
        })
        .catch((e) => toast.error(errorMessage(e)));
      return;
    }
    set((s) => ({
      users: [{ id: uid(), name, email, role, active: true, joined: todayISO() }, ...s.users],
      audit: [audit("Admin", `Created ${role} account for ${name}`), ...s.audit],
    }));
  },
  setCompanyStatus: (id: string, status: CompanyRequest["status"]) => {
    if (isApiMode()) {
      if (status === "Pending") return;
      const c = getState().companies.find((x) => x.id === id);
      apiMutate(() =>
        api.admin.verifyCompany(Number(id), status.toLowerCase() as "approved" | "rejected"),
      );
      set((s) => ({
        companies: s.companies.map((x) => (x.id === id ? { ...x, status } : x)),
        company: s.company.name === c?.name ? { ...s.company, status } : s.company,
      }));
      return;
    }
    set((s) => {
      const c = s.companies.find((x) => x.id === id);
      return {
        companies: s.companies.map((x) => (x.id === id ? { ...x, status } : x)),
        company: s.company.name === c?.name ? { ...s.company, status } : s.company,
        notifications: [
          notify({
            title: `Company ${status.toLowerCase()}`,
            body: `${c?.name ?? "Your company"} was ${status.toLowerCase()} by the admin.`,
            kind: "system",
            to: "role:hr",
          }),
          ...s.notifications,
        ],
        audit: [audit("Admin", `${status} company ${c?.name ?? id}`), ...s.audit],
      };
    });
  },
  togglePermission: (role: Role, perm: string) => {
    if (isApiMode()) {
      const cur = getState().permissions[role]?.[perm] ?? false;
      const next = !cur;
      apiMutate(() => api.admin.setPermission(role, perm, next));
      set((s) => ({
        permissions: {
          ...s.permissions,
          [role]: { ...s.permissions[role], [perm]: next },
        },
      }));
      return;
    }
    set((s) => ({
      permissions: {
        ...s.permissions,
        [role]: { ...s.permissions[role], [perm]: !s.permissions[role][perm] },
      },
    }));
  },
};

/** Candidate Ranking Agent (agents/ranking-agent.ts) applied to one job's applicants. */
export function rankCandidates(job: Job, candidates: Candidate[]) {
  return rankApplicants(job, candidates);
}

export function profileCompleteness(p: StudentProfile): number {
  const checks = [
    p.name.length > 1,
    p.college.length > 1,
    p.branch.length > 1,
    p.degree.length > 0,
    p.cgpa > 0,
    p.gradYear > 2000,
    p.headline.length > 8,
    p.skills.length >= 3,
    p.projects.some((x) => x.title),
    p.location.length > 1,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export const roleHome: Record<Role, "/student" | "/hr" | "/placement" | "/admin"> = {
  student: "/student",
  hr: "/hr",
  placement: "/placement",
  admin: "/admin",
};

export const roleLabel: Record<Role, string> = {
  student: "Student",
  hr: "HR / Company",
  placement: "Placement Cell",
  admin: "Admin",
};

export { STATUS_FLOW, DEMO_STUDENT_KEY };

// ── derived hooks (select raw slices, derive with useMemo so snapshots stay stable)
const audienceMatch = (n: AppNotification, role: Role | null, key: string | null) =>
  !n.to || n.to === key || (role && n.to === `role:${role}`);

export function useMyNotifications(): AppNotification[] {
  const all = useStore((s) => s.notifications);
  const role = useStore((s) => s.role);
  const key = useStore((s) => s.accountKey);
  return useMemo(() => all.filter((n) => audienceMatch(n, role, key)), [all, role, key]);
}

export function useMyApplications() {
  const apps = useStore((s) => s.applications);
  const candidates = useStore((s) => s.candidates);
  const key = useStore((s) => s.accountKey);
  return useMemo(
    () =>
      apps.map((a) => {
        const c = candidates.find((x) => x.studentKey === key && x.jobId === a.jobId);
        return {
          ...a,
          status: c?.status ?? a.status,
          interviewAt: c?.interviewAt,
          interviewMode: c?.interviewMode,
          interviewLocation: c?.interviewLocation,
        };
      }),
    [apps, candidates, key],
  );
}

/** HR company with the live approval status from the admin's list. */
export function useCompany(): CompanyProfile {
  const company = useStore((s) => s.company);
  const companies = useStore((s) => s.companies);
  return useMemo(
    () => ({
      ...company,
      status: companies.find((c) => c.name === company.name)?.status ?? company.status,
    }),
    [company, companies],
  );
}
