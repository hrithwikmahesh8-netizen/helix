// Domain types shared by demo data and (future) Node.js + Express API responses.
// Keep these aligned with the MySQL schema when the backend is built.

export type Role = "student" | "hr" | "placement" | "admin";

export type JobType = "Full-time" | "Internship" | "Contract";

export type JobStatus = "open" | "closed";

export interface Job {
  id: string;
  title: string;
  company: string;
  logo: string; // 2-letter monogram
  location: string;
  remote: boolean;
  type: JobType;
  salary: string;
  postedDaysAgo: number;
  skills: string[];
  niceToHave: string[];
  description: string;
  openings: number;
  status: JobStatus;
  minCgpa: number | null;
  eligibleYears: number[];
  deadline: string;
}

export type ApplicationStatus =
  "Applied" | "Screening" | "Shortlisted" | "Interview" | "Offer" | "Rejected";

export interface Application {
  id: string;
  jobId: string;
  appliedOn: string; // ISO date
  status: ApplicationStatus;
  note?: string;
  /** Job title from the API, kept for closed jobs that are no longer in the job list. */
  jobTitle?: string;
  jobCompany?: string;
}

export interface Candidate {
  id: string;
  /** account key of the student who applied (links the HR view to the student view) */
  studentKey?: string;
  name: string;
  college: string;
  branch: string;
  cgpa: number;
  skills: string[];
  atsScore: number;
  jobId: string;
  status: ApplicationStatus;
  interviewAt?: string;
  interviewMode?: "online" | "in-person" | "phone";
  interviewLocation?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string; // ISO
  read: boolean;
  kind: "match" | "status" | "interview" | "drive" | "system";
  /** audience: an account key, or `role:<role>`; undefined = everyone */
  to?: string;
}

export interface Drive {
  id: string;
  company: string;
  title: string;
  date: string;
  venue: string;
  kind: "Drive" | "Job Fair";
  registered: number;
  capacity: number;
  attended: number;
  description: string;
  /** per-student attendance records (API mode) */
  registrations?: { studentId: string; name: string; attended: boolean | null }[];
  minCgpa: number | null;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  joined: string;
}

export interface CompanyRequest {
  id: string;
  name: string;
  industry: string;
  contact: string;
  status: "Pending" | "Approved" | "Rejected";
}

export interface ProfileProject {
  title: string;
  description: string;
  link: string;
}

export interface ProfileExperience {
  company: string;
  role: string;
  duration: string;
  description: string;
}

export interface StudentProfile {
  name: string;
  email: string;
  college: string;
  branch: string;
  degree: string;
  gradYear: number;
  cgpa: number;
  headline: string;
  skills: string[];
  location: string;
  phone: string;
  linkedin: string;
  github: string;
  projects: ProfileProject[];
  experience: ProfileExperience[];
  resumeText: string;
}

export interface CompanyProfile {
  name: string;
  industry: string;
  website: string;
  about: string;
  status: CompanyRequest["status"];
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  from: string;
  at: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  action: string;
  at: string;
}

export interface EligibilityItem {
  key: string;
  label: string;
  required: string;
  actual: string;
  ok: boolean;
}

export type AptitudeCategory = "Quantitative" | "Logical" | "Verbal" | "Technical";

export interface AptitudeQuestion {
  id: string;
  category: AptitudeCategory;
  text: string;
  options: string[];
  /** the correct option, stored as text so options can be shuffled */
  answer: string;
  explanation?: string;
}

export interface AptitudeTest {
  id: string;
  title: string;
  company: string;
  jobId: string | null;
  durationMin: number;
  questions: AptitudeQuestion[];
  createdOn: string;
  open: boolean;
}

export interface TestAttempt {
  id: string;
  testId: string;
  studentName: string;
  studentKey: string;
  correct: number;
  total: number;
  percent: number;
  takenOn: string;
  secondsUsed: number;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** PBKDF2 salt + hash (browser prototype only — real auth belongs on the server) */
  salt: string;
  hash: string;
  createdAt: string;
}
