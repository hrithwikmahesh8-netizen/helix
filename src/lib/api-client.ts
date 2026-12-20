// HTTP client for the Helix API. It uses cookie sessions and sends the CSRF token
// from the readable helix_csrf cookie on mutating requests.
import { getApiBaseUrl } from "./data-mode";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
  error?: string;
  details?: unknown;
};

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const item = part.trim();
    if (item.startsWith(prefix)) return decodeURIComponent(item.slice(prefix.length));
  }
  return null;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;

  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrf = readCookie("helix_csrf");
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  const init: RequestInit = {
    method,
    headers,
    body: body ?? null,
    credentials: "include",
  };
  if (options.signal) init.signal = options.signal;
  const response = await fetch(`${getApiBaseUrl()}${path}`, init);

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    // Some error responses (for example a proxy failure) may not contain JSON.
  }

  if (!response.ok || !payload?.success) {
    throw new ApiError(
      response.status,
      payload?.error || `Request failed with status ${response.status}`,
      payload?.details,
    );
  }
  return payload.data as T;
}

export type ApiUser = {
  id: number;
  name: string;
  email: string;
  role: "student" | "hr" | "placement" | "admin";
  status?: string;
  phone?: string | null;
};

export type ApiSession = {
  user: ApiUser;
  unreadNotifications?: number;
  sessionExpiresAt?: string | null;
};

export const api = {
  health: () => apiRequest<{ status: string; time: string }>("/health"),

  auth: {
    login: (email: string, password: string) =>
      apiRequest<{ user: ApiUser }>("/auth/login", {
        method: "POST",
        body: { email, password },
      }),
    register: (payload: Record<string, unknown>) =>
      apiRequest<{ message: string; userId: number }>("/auth/register", {
        method: "POST",
        body: payload,
      }),
    logout: () => apiRequest<{ message: string }>("/auth/logout", { method: "POST" }),
    me: () => apiRequest<ApiSession>("/auth/me"),
    changePassword: (currentPassword: string, newPassword: string) =>
      apiRequest<{ message: string }>("/auth/password", {
        method: "PUT",
        body: { currentPassword, newPassword },
      }),
    forgotPassword: (email: string) =>
      apiRequest<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: { email },
      }),
    resetPassword: (token: string, password: string) =>
      apiRequest<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: { token, password },
      }),
  },

  students: {
    me: () => apiRequest<{ profile: unknown; completeness: number }>("/students/me"),
    updateMe: (payload: Record<string, unknown>) =>
      apiRequest<{ profile: unknown; completeness: number }>("/students/me", {
        method: "PUT",
        body: payload,
      }),
    dashboard: () => apiRequest<Record<string, unknown>>("/students/me/dashboard"),
  },

  jobs: {
    list: (query = "") => apiRequest<Record<string, unknown>>(`/jobs${query ? `?${query}` : ""}`),
    mine: () => apiRequest<Record<string, unknown>>("/jobs/mine"),
    get: (id: number) => apiRequest<Record<string, unknown>>(`/jobs/${id}`),
    create: (payload: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>("/jobs", { method: "POST", body: payload }),
    update: (id: number, payload: Record<string, unknown>) =>
      apiRequest<Record<string, unknown>>(`/jobs/${id}`, { method: "PUT", body: payload }),
    close: (id: number) =>
      apiRequest<Record<string, unknown>>(`/jobs/${id}/close`, { method: "POST" }),
    reopen: (id: number) =>
      apiRequest<Record<string, unknown>>(`/jobs/${id}/reopen`, { method: "POST" }),
    remove: (id: number) => apiRequest<{ message: string }>(`/jobs/${id}`, { method: "DELETE" }),
    saved: () => apiRequest<{ jobIds: number[] }>("/jobs/saved"),
    save: (id: number) => apiRequest<{ message: string }>(`/jobs/${id}/save`, { method: "POST" }),
    unsave: (id: number) => apiRequest<{ message: string }>(`/jobs/${id}/save`, { method: "DELETE" }),
    applicants: (id: number, query = "") =>
      apiRequest<Record<string, unknown>>(`/jobs/${id}/applicants${query ? `?${query}` : ""}`),
  },

  applications: {
    apply: (payload: { jobId: number; resumeId?: number; coverNote?: string }) =>
      apiRequest<{ applicationId: number; matchScore: number }>("/applications", {
        method: "POST",
        body: payload,
      }),
    mine: () => apiRequest<Record<string, unknown>>("/applications/mine"),
    withdraw: (id: number) => apiRequest<{ message: string }>(`/applications/${id}`, { method: "DELETE" }),
    get: (id: number) => apiRequest<Record<string, unknown>>(`/applications/${id}`),
    setStatus: (id: number, status: string, note?: string) =>
      apiRequest<{ id: number; status: string }>(`/applications/${id}/status`, {
        method: "PATCH",
        body: { status, note },
      }),
    scheduleInterview: (
      id: number,
      payload: { scheduledAt: string; mode: string; location?: string; notes?: string },
    ) =>
      apiRequest<Record<string, unknown>>(`/applications/${id}/interview`, {
        method: "POST",
        body: payload,
      }),
    interviewsMine: () => apiRequest<Record<string, unknown>>("/applications/interviews/mine"),
  },

  notifications: {
    list: (query = "") =>
      apiRequest<{ unread: number; notifications: Record<string, unknown>[] }>(
        `/notifications${query ? `?${query}` : ""}`,
      ),
    read: (id: number) =>
      apiRequest<{ message: string }>(`/notifications/${id}/read`, { method: "PATCH" }),
    readAll: () => apiRequest<{ message: string }>("/notifications/read-all", { method: "POST" }),
  },

  tests: {
    list: () => apiRequest<{ tests: Record<string, unknown>[] }>("/aptitude-tests"),
    get: (id: number) => apiRequest<{ test: Record<string, unknown> }>(`/aptitude-tests/${id}`),
    create: (payload: Record<string, unknown>) =>
      apiRequest<{ test: Record<string, unknown> }>("/aptitude-tests", { method: "POST", body: payload }),
    toggle: (id: number, open: boolean) =>
      apiRequest<{ test: Record<string, unknown> }>(`/aptitude-tests/${id}`, {
        method: "PATCH",
        body: { open },
      }),
    submit: (id: number, payload: { answers: Record<string, string>; secondsUsed: number }) =>
      apiRequest<{ attempt: Record<string, unknown> }>(`/aptitude-tests/${id}/attempts`, {
        method: "POST",
        body: payload,
      }),
    attempts: (id: number) =>
      apiRequest<{ attempts: Record<string, unknown>[] }>(`/aptitude-tests/${id}/attempts`),
    mine: () => apiRequest<{ attempts: Record<string, unknown>[] }>("/aptitude-tests/attempts/mine"),
  },

  announcements: {
    list: () => apiRequest<{ announcements: Record<string, unknown>[] }>("/announcements"),
    create: (payload: { title: string; body: string; audience?: "all" | "student" | "hr" }) =>
      apiRequest<{ id: number }>("/announcements", { method: "POST", body: payload }),
    remove: (id: number) =>
      apiRequest<{ message: string }>(`/announcements/${id}`, { method: "DELETE" }),
  },

  resumes: {
    upload: (file: File) => {
      const form = new FormData();
      form.append("resume", file);
      return apiRequest<{
        resume: { id: number; originalName: string; sizeBytes: number };
        analysis: { status: string; statusMessage?: string; atsScore?: number | null } | null;
      }>("/resumes", { method: "POST", body: form });
    },
    list: () => apiRequest<{ resumes: Record<string, unknown>[] }>("/resumes"),
    latest: () =>
      apiRequest<{
        resume: { id: number; originalName: string; createdAt: string; text: string; atsScore?: number | null } | null;
      }>("/resumes/latest"),
    tailored: (id: number, jobId: number) =>
      apiRequest<{
        job: { id: number; title: string };
        ats: {
          score: number;
          rating: string;
          components: { key: string; label: string; score: number; weight: number; points: number; details: string[] }[];
          issues: { severity: string; component: string; message: string }[];
          recommendations: string[];
          context: { mode: string; jobTitle: string | null; missingJobSkills: string[]; missingRoleSkills: string[]; closestRole: string | null };
          disclaimer: string;
        };
      }>(`/resumes/${id}/tailored?jobId=${jobId}`),
    remove: (id: number) => apiRequest<{ message: string }>(`/resumes/${id}`, { method: "DELETE" }),
  },

  recruiter: {
    company: () => apiRequest<{ company: Record<string, unknown> }>("/recruiter/company"),
    updateCompany: (payload: Record<string, unknown>) =>
      apiRequest<{ company: Record<string, unknown> }>("/recruiter/company", {
        method: "PUT",
        body: payload,
      }),
  },

  placement: {
    drives: () => apiRequest<{ drives: Record<string, unknown>[] }>("/placement/drives"),
    drive: (id: number) => apiRequest<Record<string, unknown>>(`/placement/drives/${id}`),
    updateDriveAttendance: (driveId: number, studentId: number, attended: boolean) =>
      apiRequest<{ message: string }>(`/placement/drives/${driveId}/registrations/${studentId}`, {
        method: "PATCH",
        body: { attended },
      }),
    fairRegistrations: (fairId: number) =>
      apiRequest<{ registrations: Record<string, unknown>[] }>(`/placement/fairs/${fairId}/registrations`),
    updateFairAttendance: (fairId: number, studentId: number, attended: boolean) =>
      apiRequest<{ message: string }>(`/placement/fairs/${fairId}/registrations/${studentId}`, {
        method: "PATCH",
        body: { attended },
      }),
    createDrive: (payload: Record<string, unknown>) =>
      apiRequest<{ id: number }>("/placement/drives", { method: "POST", body: payload }),
    registerDrive: (id: number) =>
      apiRequest<{ message: string }>(`/placement/drives/${id}/register`, { method: "POST" }),
    unregisterDrive: (id: number) =>
      apiRequest<{ message: string }>(`/placement/drives/${id}/register`, { method: "DELETE" }),
    fairs: () => apiRequest<{ fairs: Record<string, unknown>[] }>("/placement/fairs"),
    createFair: (payload: Record<string, unknown>) =>
      apiRequest<{ id: number }>("/placement/fairs", { method: "POST", body: payload }),
    registerFair: (id: number) =>
      apiRequest<{ message: string }>(`/placement/fairs/${id}/register`, { method: "POST" }),
    unregisterFair: (id: number) =>
      apiRequest<{ message: string }>(`/placement/fairs/${id}/register`, { method: "DELETE" }),
    results: () => apiRequest<{ results: Record<string, unknown>[] }>("/placement/results"),
  },

  observability: {
    reportClientError: (payload: {
      message: string;
      stack?: string;
      url?: string;
      userAgent?: string;
      requestId?: string;
    }) => apiRequest<{ message: string }>("/client-errors", { method: "POST", body: payload }),
  },

  admin: {
    users: (query = "") =>
      apiRequest<Record<string, unknown>>(`/admin/users${query ? `?${query}` : ""}`),
    companies: (query = "") =>
      apiRequest<Record<string, unknown>>(`/admin/companies${query ? `?${query}` : ""}`),
    stats: () => apiRequest<Record<string, unknown>>("/admin/stats"),
    auditLogs: (query = "") =>
      apiRequest<Record<string, unknown>>(`/admin/audit-logs${query ? `?${query}` : ""}`),
    jobs: () => apiRequest<{ jobs: Record<string, unknown>[] }>("/admin/jobs"),
    createUser: (payload: {
      name: string;
      email: string;
      password: string;
      role: "placement" | "admin" | "student";
    }) => apiRequest<{ id: number }>("/admin/users", { method: "POST", body: payload }),
    setUserRole: (id: number, role: "student" | "placement" | "admin") =>
      apiRequest<{ id: number; role: string }>(`/admin/users/${id}/role`, {
        method: "PATCH",
        body: { role },
      }),
    setUserStatus: (id: number, status: "active" | "inactive" | "suspended") =>
      apiRequest<{ id: number; status: string }>(`/admin/users/${id}/status`, {
        method: "PATCH",
        body: { status },
      }),
    verifyCompany: (id: number, status: "approved" | "rejected", note?: string) =>
      apiRequest<{ id: number; verificationStatus: string }>(
        `/admin/companies/${id}/verification`,
        { method: "PATCH", body: { status, note } },
      ),
    permissions: () =>
      apiRequest<{ permissions: Record<string, Record<string, boolean>> }>("/admin/permissions"),
    setPermission: (role: string, permission: string, enabled: boolean) =>
      apiRequest<{ role: string; permission: string; enabled: boolean }>("/admin/permissions", {
        method: "PATCH",
        body: { role, permission, enabled },
      }),
  },
};
