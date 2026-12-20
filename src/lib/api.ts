// Service layer for the demo mode. Today it resolves local demo data with simulated latency.
// The real HTTP client is src/lib/api-client.ts. Use src/lib/data-mode.ts to choose demo or api mode.
import { api } from "./api-client";
import { isApiMode } from "./data-mode";
import { extractResumeText } from "./parse-resume";
import { getJobs } from "./store";
import type { Job } from "./types";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJobs(): Promise<Job[]> {
  if (!isApiMode()) await delay(400);
  return getJobs().filter((j) => j.status === "open");
}

export function getJob(id: string): Job | undefined {
  return getJobs().find((j) => j.id === id);
}

export async function uploadResume(
  file: File,
): Promise<{ text: string; serverAts: number | null }> {
  let serverAts: number | null = null;
  if (isApiMode()) {
    const res = await api.resumes.upload(file);
    if (res.analysis?.status && res.analysis.status !== "ok") {
      throw new Error(res.analysis.statusMessage || "The server could not read this resume.");
    }
    if (typeof res.analysis?.atsScore === "number") serverAts = res.analysis.atsScore;
  }
  const text = await extractResumeText(file);
  return { text, serverAts };
}

export function safeCsv(rows: string[][]): string {
  const cell = (v: string) => {
    const t = /^[=+\-@]/.test(v) ? `'${v}` : v;
    if (/[",\n]/.test(t)) return `"${t.replace(/"/g, '""')}"`;
    return t;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\n");
}

export function downloadCsv(filename: string, rows: string[][]) {
  const blob = new Blob([safeCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
