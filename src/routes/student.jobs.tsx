import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Search,
  SearchX,
  Wifi,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { MatchBadge, Monogram, Panel, ScoreRing } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { matchJob, rankJobsForStudent } from "@/lib/agents/matching-agent";
import { analyzeResume } from "@/lib/ats";
import { api } from "@/lib/api-client";
import { isApiMode } from "@/lib/data-mode";
import { actions, useMyApplications, useStore } from "@/lib/store";
import type { Job, JobType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/student/jobs")({
  validateSearch: (s: Record<string, unknown>): { job?: string } =>
    typeof s["job"] === "string" ? { job: s["job"] } : {},
  head: () => ({
    meta: [
      { title: "Discover jobs — Helix" },
      {
        name: "description",
        content:
          "Search roles ranked by how well your skills match, with exact skill gaps and eligibility.",
      },
      { property: "og:title", content: "Discover jobs — Helix" },
      { property: "og:description", content: "Find roles where your skills already fit." },
    ],
  }),
  component: Jobs,
});

const types: JobType[] = ["Full-time", "Internship", "Contract"];

function Jobs() {
  const { job: initial } = Route.useSearch();
  const hydrated = useStore((s) => s.hydrated);
  const jobs = useStore((s) => s.jobs);
  const profile = useStore((s) => s.profile);
  const saved = useStore((s) => s.savedJobIds);
  const tests = useStore((s) => s.tests);
  const applications = useMyApplications();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [typeF, setTypeF] = useState<JobType[]>([]);
  const [remote, setRemote] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [min, setMin] = useState([0]);
  const [sel, setSel] = useState<string | undefined>(initial);
  const [applyOpen, setApplyOpen] = useState(false);
  const [note, setNote] = useState("");
  const resumeId = useStore((s) => s.resumeId);
  const resumeText = useStore((s) => s.profile.resumeText);
  const [tailored, setTailored] = useState<{ score: number; missing: string[] } | null>(null);
  const [tailoredLoading, setTailoredLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDq(q.toLowerCase()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const ranked = useMemo(
    () =>
      rankJobsForStudent(
        profile,
        jobs.filter((j) => j.status === "open"),
      ),
    [profile, jobs],
  );
  const list = useMemo(
    () =>
      ranked.filter(
        ({ job: j, match: m }) =>
          (!dq ||
            `${j.title} ${j.company} ${j.skills.join(" ")} ${j.location}`
              .toLowerCase()
              .includes(dq)) &&
          (typeF.length === 0 || typeF.includes(j.type)) &&
          (!remote || j.remote) &&
          (!savedOnly || saved.includes(j.id)) &&
          m.score >= (min[0] ?? 0),
      ),
    [ranked, dq, typeF, remote, savedOnly, saved, min],
  );

  const current = list.find((x) => x.job.id === sel) ?? list[0];
  const applied = (j: Job) => applications.some((a) => a.jobId === j.id);
  const job = current?.job;
  const m = job ? matchJob(profile, job) : undefined;
  const test = job ? tests.find((t) => t.jobId === job.id && t.open) : undefined;
  const profileThin = profile.skills.length === 0 || profile.cgpa === 0;

  // Surface the job-tailored ATS for the selected vacancy.
  useEffect(() => {
    if (!job) {
      setTailored(null);
      return;
    }
    let cancelled = false;
    setTailoredLoading(true);
    (async () => {
      try {
        if (isApiMode() && resumeId) {
          const res = await api.resumes.tailored(resumeId, Number(job.id));
          if (cancelled) return;
          setTailored({
            score: res.ats.score,
            missing: res.ats.context?.missingJobSkills ?? [],
          });
        } else {
          const text = resumeText || "";
          if (text.trim().length >= 80) {
            const r = analyzeResume(text, job.skills);
            if (cancelled) return;
            setTailored({ score: r.total, missing: r.missingKeywords });
          } else {
            if (!cancelled) setTailored(null);
          }
        }
      } catch {
        if (!cancelled) setTailored(null);
      } finally {
        if (!cancelled) setTailoredLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [job?.id, resumeId, resumeText, isApiMode()]);

  const submitApply = () => {
    if (!job || !m) return;
    actions.apply(job.id, note, `${job.title} at ${job.company}`);
    setApplyOpen(false);
    setNote("");
    toast.success("Application sent", {
      description: `${job.company} will see your ${m.score}% match.`,
    });
  };

  return (
    <AppShell
      allow={["student"]}
      title="Discover jobs"
      subtitle="Ranked by the Job Matching Agent."
    >
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, company, skill or city…"
            className="h-11 pl-9"
            aria-label="Search jobs"
          />
          {q && (
            <button
              aria-label="Clear search"
              onClick={() => setQ("")}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {types.map((t) => (
            <button
              key={t}
              aria-pressed={typeF.includes(t)}
              onClick={() =>
                setTypeF(typeF.includes(t) ? typeF.filter((x) => x !== t) : [...typeF, t])
              }
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                typeF.includes(t)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:border-foreground/40",
              )}
            >
              {t}
            </button>
          ))}
          <label className="ml-2 flex items-center gap-2 text-sm">
            <Switch checked={remote} onCheckedChange={setRemote} /> Remote
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={savedOnly} onCheckedChange={setSavedOnly} /> Saved
          </label>
          <div className="ml-2 flex w-40 items-center gap-2 text-sm">
            <span className="whitespace-nowrap font-mono text-xs">≥{min[0]}%</span>
            <Slider
              value={min}
              onValueChange={setMin}
              max={100}
              step={5}
              aria-label="Minimum match"
            />
          </div>
        </div>
      </div>

      {profileThin && (
        <p className="mb-4 flex items-start gap-2 rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <span>
            Your profile is missing {profile.skills.length === 0 ? "skills" : "your CGPA"}, so
            matches and eligibility are incomplete.{" "}
            <Link to="/profile" className="text-primary underline">
              Complete your profile
            </Link>{" "}
            or{" "}
            <Link to="/student/resume" className="text-primary underline">
              import it from a resume
            </Link>
            .
          </span>
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="space-y-2" aria-live="polite">
          {!hydrated &&
            Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
          {hydrated && list.length === 0 && (
            <Panel className="text-center">
              <SearchX className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">No roles match those filters</p>
              <Button
                variant="link"
                onClick={() => {
                  setQ("");
                  setTypeF([]);
                  setRemote(false);
                  setSavedOnly(false);
                  setMin([0]);
                }}
              >
                Clear filters
              </Button>
            </Panel>
          )}
          {list.map(({ job: j, match: mm }) => (
            <button
              key={j.id}
              onClick={() => setSel(j.id)}
              aria-pressed={current?.job.id === j.id}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg border p-4 text-left transition-colors hover:border-foreground/30",
                current?.job.id === j.id ? "border-primary bg-primary/5" : "border-border bg-card",
              )}
            >
              <Monogram text={j.logo} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{j.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {j.company} · {j.type} ·{" "}
                  {j.postedDaysAgo === 0 ? "today" : `${j.postedDaysAgo}d ago`}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <MatchBadge score={mm.score} />
                {applied(j) ? (
                  <span className="font-mono text-[10px] text-primary">APPLIED</span>
                ) : (
                  !mm.eligible &&
                  mm.eligibility.length > 0 && (
                    <span className="font-mono text-[10px] text-destructive">NOT ELIGIBLE</span>
                  )
                )}
              </div>
            </button>
          ))}
        </div>

        {job && m && (
          <Panel key={job.id} className="animate-rise lg:sticky lg:top-24 lg:self-start">
            <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
              <div className="flex gap-4">
                <Monogram text={job.logo} className="size-14 text-lg" />
                <div>
                  <h2 className="text-3xl font-bold">{job.title}</h2>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span>{job.company}</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3" />
                      {job.location}
                    </span>
                    {job.remote && (
                      <span className="flex items-center gap-1">
                        <Wifi className="size-3" />
                        Remote
                      </span>
                    )}
                    <span className="text-foreground">{job.salary}</span>
                  </div>
                </div>
              </div>
              <ScoreRing value={m.score} size={110} label="match" />
            </div>
            <p className="mt-6 text-muted-foreground">{job.description}</p>

            <div className="mt-4 rounded-md border border-border p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">Job-tailored ATS</span>
                {tailoredLoading ? (
                  <span className="text-xs text-muted-foreground">loading…</span>
                ) : tailored ? (
                  <span className="font-mono text-primary">{tailored.score}/100</span>
                ) : (
                  <span className="text-xs text-muted-foreground">n/a</span>
                )}
              </div>
              {tailored?.missing?.length ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Missing for this role: {tailored.missing.join(", ")}
                </p>
              ) : tailored ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  All required skills covered.
                </p>
              ) : null}
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-md border border-primary/30 p-4">
                <div className="mb-3 font-mono text-xs uppercase tracking-widest text-primary">
                  You have ({m.matched.length + m.bonus.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {[...m.matched, ...m.bonus].map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 rounded-sm bg-primary/10 px-2 py-1 text-xs text-primary"
                    >
                      <Check className="size-3" />
                      {s}
                    </span>
                  ))}
                  {m.matched.length + m.bonus.length === 0 && (
                    <span className="text-sm text-muted-foreground">No overlap yet</span>
                  )}
                </div>
              </div>
              <div className="rounded-md border border-accent/30 p-4">
                <div className="mb-3 font-mono text-xs uppercase tracking-widest text-accent">
                  To learn ({m.missing.length + m.related.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {m.related.map((r) => (
                    <span
                      key={r.need}
                      title={`You know ${r.have}`}
                      className="rounded-sm border border-dashed border-accent/50 px-2 py-1 text-xs text-accent"
                    >
                      {r.need} <span className="opacity-60">≈ {r.have}</span>
                    </span>
                  ))}
                  {m.missing.map((s) => (
                    <span key={s} className="rounded-sm bg-accent/10 px-2 py-1 text-xs text-accent">
                      {s}
                    </span>
                  ))}
                  {m.missing.length + m.related.length === 0 && (
                    <span className="text-sm text-muted-foreground">
                      Every required skill covered 🎯
                    </span>
                  )}
                </div>
              </div>
            </div>

            <details className="mt-4 rounded-md border border-border p-3 text-sm">
              <summary className="cursor-pointer font-medium">
                Why {m.score}%?{" "}
                <span className="font-normal text-muted-foreground">
                  (skills {m.skillScore} × 75% + text similarity {m.semanticScore} × 25%)
                </span>
              </summary>
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                {m.reasons.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-primary">›</span>
                    {r}
                  </li>
                ))}
              </ul>
              {m.sharedTerms.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Shared terms: {m.sharedTerms.join(", ")}
                </p>
              )}
            </details>

            {m.eligibility.length > 0 && (
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {m.eligibility.map((e) => (
                  <div
                    key={e.key}
                    className={cn(
                      "rounded-md border p-3 text-xs",
                      e.ok ? "border-border" : "border-destructive/40 bg-destructive/5",
                    )}
                  >
                    <div className="flex items-center gap-1 font-medium">
                      {e.ok ? (
                        <CheckCircle2 className="size-3.5 text-primary" />
                      ) : (
                        <XCircle className="size-3.5 text-destructive" />
                      )}
                      {e.label}
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      Needs {e.required} · you: {e.actual}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              <Button
                size="lg"
                disabled={applied(job) || !m.eligible}
                onClick={() => setApplyOpen(true)}
              >
                {applied(job) ? "Applied ✓" : m.eligible ? "Apply now" : "Not eligible"}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => {
                  actions.toggleSaveJob(job.id);
                  toast(saved.includes(job.id) ? "Removed from saved" : "Saved for later");
                }}
              >
                {saved.includes(job.id) ? <BookmarkCheck /> : <Bookmark />}{" "}
                {saved.includes(job.id) ? "Saved" : "Save"}
              </Button>
              {test && (
                <Button asChild size="lg" variant="outline">
                  <Link to="/student/tests">
                    <ClipboardCheck /> Aptitude test
                  </Link>
                </Button>
              )}
            </div>
          </Panel>
        )}
      </div>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply to {job?.title}</DialogTitle>
            <DialogDescription>
              {job?.company} will receive your profile, latest ATS score and {m?.score}% match
              breakdown.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note to the recruiter…"
            rows={4}
            maxLength={500}
            aria-label="Note to recruiter"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplyOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitApply}>Send application</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
