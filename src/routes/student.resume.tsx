import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  GraduationCap,
  Lightbulb,
  Link2,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AgentPipeline } from "@/components/agent-pipeline";
import { MatchBadge, Monogram, Panel, ScoreRing, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { runPipeline, type PipelineResult } from "@/lib/agents/orchestrator";
import { uploadResume } from "@/lib/api";
import { api } from "@/lib/api-client";
import { isApiMode } from "@/lib/data-mode";
import { analyzeResume } from "@/lib/ats";
import { demoSampleResume } from "@/lib/demo-data";
import { actions, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/student/resume")({
  head: () => ({
    meta: [
      { title: "Resume lab — Helix" },
      {
        name: "description",
        content:
          "Five AI agents parse your resume, extract skills, score it for ATS and match it to jobs — every point explained.",
      },
      { property: "og:title", content: "Resume lab — Helix" },
      {
        property: "og:description",
        content: "See exactly why your resume scores the way it does.",
      },
    ],
  }),
  component: ResumeLab,
});

const ringColors = [
  "var(--primary)",
  "var(--accent)",
  "var(--sky)",
  "var(--warn)",
  "var(--chart-5)",
  "var(--chart-3)",
];
const sevStyle = {
  high: "border-destructive/50 text-destructive",
  medium: "border-warn/50 text-warn",
  low: "border-border text-muted-foreground",
} as const;

function ResumeLab() {
  const profile = useStore((s) => s.profile);
  const jobs = useStore((s) => s.jobs);
  const storedFileName = useStore((s) => s.resumeFileName);
  const resumeId = useStore((s) => s.resumeId);
  const lastAts = useStore((s) => s.lastAts);
  const [tailoredAts, setTailoredAts] = useState<number | null>(null);
  const apiMode = isApiMode();
  const openJobs = useMemo(() => jobs.filter((j) => j.status === "open"), [jobs]);
  const [text, setText] = useState(profile.resumeText || (apiMode ? "" : demoSampleResume));
  // API data arrives after the first render, so fill the box when the stored resume loads.
  useEffect(() => {
    if (!profile.resumeText) return;
    setText((cur) => cur || profile.resumeText);
  }, [profile.resumeText]);

  const [target, setTarget] = useState(openJobs[0]?.id ?? "");
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [runId, setRunId] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Surface the job-tailored ATS for the currently selected target role.
  useEffect(() => {
    const job = openJobs.find((j) => j.id === target) ?? openJobs[0];
    if (!job) {
      setTailoredAts(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (isApiMode() && resumeId) {
          const res = await api.resumes.tailored(resumeId, Number(job.id));
          if (!cancelled) setTailoredAts(res.ats.score);
        } else {
          const src = text.trim().length >= 80 ? text : "";
          if (src) {
            const r = analyzeResume(src, job.skills);
            if (!cancelled) setTailoredAts(r.total);
          } else {
            if (!cancelled) setTailoredAts(null);
          }
        }
      } catch {
        if (!cancelled) setTailoredAts(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [target, resumeId, text, openJobs]);

  const run = (source = text) => {
    const job = openJobs.find((j) => j.id === target) ?? openJobs[0];
    if (!job) {
      toast.error("There are no open vacancies to score against yet.");
      return;
    }
    if (source.trim().length < 80) {
      toast.error("Add at least a few lines of resume text first.");
      return;
    }
    setLoading(true);
    setResult(null);
    setTimeout(() => {
      const r = runPipeline({ text: source, profile, jobs, target: job });
      setResult(r);
      setRunId((n) => n + 1);
      if (!isApiMode()) actions.setLastAts(r.ats.total, source);
      setLoading(false);
    }, 700);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = toast.loading(`Reading ${f.name}…`);
    try {
      const { text: extracted, serverAts } = await uploadResume(f);
      setText(extracted);
      setFileName(f.name);
      if (isApiMode()) actions.setResumeFileName(f.name);
      toast.success(`Extracted ${extracted.split(/\s+/).length} words from ${f.name}`, { id: t });
      run(extracted);
      // In API mode the server's score is the source of truth, not the in-browser agents'.
      if (isApiMode() && serverAts != null) actions.setLastAts(serverAts, extracted);
    } catch (e) {
      toast.error((e as Error).message, { id: t });
    }
  };

  const addSkills = () => {
    if (!result) return;
    const names = result.skills.skills
      .filter((s) => !s.implied && s.confidence >= 0.6)
      .map((s) => s.name);
    actions.confirmSkills(names);
    toast.success(`Added ${names.length} verified skills to your profile`);
  };

  const fillProfile = () => {
    if (!result) return;
    const p = result.parsed;
    const patch: Parameters<typeof actions.updateProfile>[0] = {};
    if (!profile.headline && p.headline) patch.headline = p.headline;
    if (!profile.phone && p.phone) patch.phone = p.phone;
    if (!profile.linkedin && p.linkedin) patch.linkedin = p.linkedin;
    if (!profile.github && p.github) patch.github = p.github;
    if (!profile.location && p.location) patch.location = p.location;
    if (profile.projects.length === 0 && p.projects.length)
      patch.projects = p.projects.map((x) => ({
        title: x.name,
        description: [x.description, ...x.bullets].filter(Boolean).join(" "),
        link: "",
      }));
    if (profile.experience.length === 0 && p.experience.length)
      patch.experience = p.experience.map((x) => ({
        company: x.org,
        role: x.title,
        duration: x.period,
        description: x.bullets.join("; "),
      }));
    if (Object.keys(patch).length === 0) {
      toast("Your profile already has these details.");
      return;
    }
    actions.updateProfile(patch);
    toast.success("Filled empty profile fields from your resume");
  };

  const r = result;
  // In API mode the server's ATS score is the only total we show; the browser
  // pipeline still runs for skills, tips and the six signal breakdown.
  const displayTotal = apiMode ? (lastAts ?? 0) : (r?.ats.total ?? 0);
  return (
    <AppShell
      allow={["student"]}
      title="Resume lab"
      subtitle="Every point explained. Nothing hidden."
    >
      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Panel className="self-start">
          <SectionTitle eyebrow="Input" title="Your resume" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void onFile(e.dataTransfer.files[0]);
            }}
            className="mb-4 flex w-full flex-col items-center gap-2 rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            <FileUp className="size-6 text-primary" />
            {fileName || storedFileName ? (
              <span className="text-foreground">
                {fileName ?? storedFileName} · click to replace
              </span>
            ) : apiMode ? (
              "Drop a PDF or DOCX — or click to browse"
            ) : (
              "Drop a PDF, DOCX or TXT — or click to browse"
            )}
            <span className="text-xs">
              {apiMode
                ? "Max 5 MB · PDF or DOCX · uploaded to your account on the server"
                : "Max 5 MB · parsed in your browser, never uploaded"}
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={apiMode ? ".pdf,.docx" : ".pdf,.docx,.txt"}
            className="hidden"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            className="font-mono text-xs"
            aria-label="Resume text"
            placeholder="…or paste your resume text here"
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger className="w-64" aria-label="Target role">
                <SelectValue placeholder="Target role" />
              </SelectTrigger>
              <SelectContent>
                {openJobs.map((j) => (
                  <SelectItem key={j.id} value={j.id}>
                    Target: {j.title} · {j.company}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={() => run()} disabled={loading}>
              <Sparkles /> {loading ? "Running agents…" : "Run AI agents"}
            </Button>
            {!text && !apiMode && (
              <Button variant="outline" onClick={() => setText(demoSampleResume)}>
                Load sample resume
              </Button>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Scanned or image-only PDFs can't be read (no OCR). The agents use rule-based NLP and
            TF-IDF — no language model is called.{" "}
            {apiMode
              ? "An uploaded file is stored on the server; the scoring agents run in your browser."
              : "Nothing leaves your device."}
          </p>
          {r && (
            <div className="mt-6">
              <div className="mb-2 font-mono text-xs uppercase tracking-widest text-primary">
                Agent pipeline
              </div>
              <AgentPipeline key={runId} runs={r.runs} />
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          {loading && (
            <Panel className="relative overflow-hidden">
              <div className="absolute inset-x-0 h-px animate-scan bg-primary shadow-glow" />
              <div className="flex gap-6">
                <Skeleton className="size-36 rounded-full" />
                <div className="flex-1 space-y-3">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                </div>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-square rounded-full" />
                ))}
              </div>
            </Panel>
          )}
          {!loading && !r && (
            <Panel className="grid min-h-80 place-items-center text-center">
              <div>
                <ScoreRing value={0} size={120} label="waiting" />
                <p className="mt-4 max-w-xs text-sm text-muted-foreground">
                  Upload or paste a resume and run the agents to see your ATS score, extracted
                  profile, skills, tips and job matches.
                </p>
              </div>
            </Panel>
          )}
          {r && (
            <Panel className="animate-rise">
              <div className="flex flex-col items-center gap-6 sm:flex-row">
                <ScoreRing value={displayTotal} size={170} label="ATS total" />
                <div>
                  <h2 className="text-3xl font-bold">
                    {displayTotal >= 80
                      ? "Interview-ready."
                      : displayTotal >= 60
                        ? "Close. Sharpen it."
                        : "Needs work."}
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Weighted sum of six signals for{" "}
                    <span className="text-foreground">
                      {openJobs.find((j) => j.id === target)?.title}
                    </span>
                    . {r.ats.wordCount} words analysed.{" "}
                    {apiMode
                      ? "The total shown is your server-stored score."
                      : "Saved as your latest score."}
                  </p>
                  {tailoredAts != null && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Job-tailored ATS for{" "}
                      <span className="text-foreground">
                        {openJobs.find((j) => j.id === target)?.title}
                      </span>
                      : <span className="font-mono text-primary">{tailoredAts}/100</span>
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" onClick={addSkills}>
                      <UserPlus /> Add verified skills to profile
                    </Button>
                    <Button size="sm" variant="outline" onClick={fillProfile}>
                      Fill empty profile fields
                    </Button>
                  </div>
                </div>
              </div>
              <div className="mt-8 grid grid-cols-3 gap-4 sm:grid-cols-6">
                {r.ats.categories.map((c, i) => (
                  <div key={c.key} className="text-center">
                    <ScoreRing
                      value={c.score}
                      size={76}
                      stroke={7}
                      color={ringColors[i] ?? "var(--primary)"}
                    />
                    <div className="mt-2 text-xs font-medium">{c.label}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {Math.round(c.weight * 100)}% weight
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {r && (
            <Tabs defaultValue="tips" className="animate-rise">
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="tips">Tips ({r.ats.tips.length})</TabsTrigger>
                <TabsTrigger value="why">Why this score</TabsTrigger>
                <TabsTrigger value="skills">Skills ({r.skills.skills.length})</TabsTrigger>
                <TabsTrigger value="parsed">Parsed profile</TabsTrigger>
                <TabsTrigger value="matches">Job matches</TabsTrigger>
                <TabsTrigger value="gaps">Skill gaps</TabsTrigger>
              </TabsList>

              <TabsContent value="tips">
                <Panel className="border-accent/40">
                  <SectionTitle eyebrow="AI resume tips" title="Fix these first" />
                  {r.ats.tips.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nothing to fix. Ship it.</p>
                  ) : (
                    <ol className="space-y-3">
                      {r.ats.tips.map((t) => (
                        <li key={t.id} className="flex gap-3 text-sm">
                          <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium">{t.title}</div>
                            <div className="text-muted-foreground">{t.detail}</div>
                          </div>
                          <span
                            className={cn(
                              "h-fit shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px]",
                              sevStyle[t.severity],
                            )}
                          >
                            ≈ +{t.gain} pts
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </TabsContent>

              <TabsContent value="why">
                <Panel>
                  <SectionTitle eyebrow="Breakdown" title="Why this score" />
                  <ul className="space-y-3">
                    {r.ats.categories.map((c) => (
                      <li
                        key={c.key}
                        className="grid grid-cols-[120px_1fr_40px] items-center gap-3 text-sm"
                      >
                        <span>{c.label}</span>
                        <div>
                          <div className="h-2 rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-[width] duration-1000"
                              style={{ width: `${c.score}%` }}
                            />
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">{c.detail}</div>
                        </div>
                        <span className="text-right font-mono">{c.score}</span>
                      </li>
                    ))}
                  </ul>
                  {r.ats.credibility < 1 && (
                    <p className="mt-4 rounded-md border border-warn/40 bg-warn/5 p-3 text-xs text-muted-foreground">
                      Content credibility is {Math.round(r.ats.credibility * 100)}%: only{" "}
                      {r.ats.rawTotal} → {r.ats.total} after scaling, because few skills, action
                      verbs, education or measurable results were recognised.
                    </p>
                  )}
                  <div className="mt-6 grid gap-2 sm:grid-cols-2">
                    {r.ats.checks.map((c) => (
                      <div key={c.key} className="flex items-start gap-2 text-sm">
                        {c.ok ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                        ) : (
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
                        )}
                        <span>
                          <span className="font-medium">{c.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {c.detail}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </Panel>
              </TabsContent>

              <TabsContent value="skills">
                <Panel>
                  <SectionTitle eyebrow="Skill Extraction Agent" title="Skills found" />
                  {Object.entries(r.skills.byCategory).map(([cat, list]) => (
                    <div key={cat} className="mb-4">
                      <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                        {cat}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {list.map((s) => (
                          <span
                            key={s.name}
                            title={
                              s.implied
                                ? `Inferred from ${s.impliedFrom}`
                                : `Seen ${s.mentions}× in ${s.evidence.join(", ") || "text"}`
                            }
                            className={cn(
                              "inline-flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-xs",
                              s.implied
                                ? "border border-dashed border-border text-muted-foreground"
                                : "bg-primary/10 text-primary",
                            )}
                          >
                            {s.implied ? (
                              <Link2 className="size-3" />
                            ) : (
                              <CheckCircle2 className="size-3" />
                            )}
                            {s.name}
                            <span className="opacity-60">{Math.round(s.confidence * 100)}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                  {r.ats.missingKeywords.length > 0 && (
                    <div className="mt-2">
                      <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-destructive">
                        Missing for target role
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.ats.missingKeywords.map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 rounded-sm bg-destructive/10 px-2 py-1 font-mono text-xs text-destructive"
                          >
                            <XCircle className="size-3" />
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="mt-4 text-xs text-muted-foreground">
                    Dashed chips are inferred (for example Express implies Node.js). Confidence
                    rises when a skill is evidenced in experience or projects, not only listed.
                    {r.skills.unproven.length > 0 &&
                      ` Unproven: ${r.skills.unproven.slice(0, 6).join(", ")}.`}
                  </p>
                </Panel>
              </TabsContent>

              <TabsContent value="parsed">
                <Panel>
                  <SectionTitle
                    eyebrow="Resume Parsing Agent"
                    title={`${r.parsed.completeness}% complete`}
                  />
                  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    {(
                      [
                        ["Name", r.parsed.name],
                        ["Headline", r.parsed.headline],
                        ["Email", r.parsed.email],
                        ["Phone", r.parsed.phone],
                        ["Location", r.parsed.location],
                        ["LinkedIn / GitHub", r.parsed.linkedin || r.parsed.github],
                      ] as const
                    ).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex justify-between gap-3 border-b border-border py-1"
                      >
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd className={cn("truncate text-right", !v && "text-destructive")}>
                          {v || "not found"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {r.parsed.education.length > 0 && (
                    <div className="mt-5">
                      <div className="mb-2 flex items-center gap-1 text-sm font-medium">
                        <GraduationCap className="size-4 text-primary" /> Education
                      </div>
                      {r.parsed.education.map((e, i) => (
                        <p key={i} className="text-sm text-muted-foreground">
                          {e.degree || e.raw}
                          {e.institution && ` · ${e.institution}`}
                          {e.period && ` · ${e.period}`}
                          {e.score && ` · ${e.score}`}
                        </p>
                      ))}
                    </div>
                  )}
                  {r.parsed.experience.length > 0 && (
                    <div className="mt-5">
                      <div className="mb-2 text-sm font-medium">Experience</div>
                      {r.parsed.experience.map((e, i) => (
                        <div key={i} className="mb-2 text-sm">
                          <span>
                            {e.title}
                            {e.org && ` · ${e.org}`}
                          </span>
                          <span className="text-xs text-muted-foreground"> {e.period}</span>
                          <ul className="ml-4 list-disc text-xs text-muted-foreground">
                            {e.bullets.map((b, k) => (
                              <li key={k}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                  {r.parsed.projects.length > 0 && (
                    <div className="mt-5">
                      <div className="mb-2 text-sm font-medium">Projects</div>
                      {r.parsed.projects.map((p, i) => (
                        <p key={i} className="text-sm">
                          <span className="font-medium">{p.name}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            — {[p.description, ...p.bullets].filter(Boolean).join(" ")}
                          </span>
                        </p>
                      ))}
                    </div>
                  )}
                </Panel>
              </TabsContent>

              <TabsContent value="matches">
                <Panel>
                  <SectionTitle eyebrow="Job Matching Agent" title="Where this resume fits" />
                  <ul className="divide-y divide-border">
                    {r.ranked.slice(0, 5).map(({ job, match: m }) => (
                      <li key={job.id}>
                        <Link
                          to="/student/jobs"
                          search={{ job: job.id }}
                          className="group flex items-center gap-3 py-3"
                        >
                          <Monogram text={job.logo} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium group-hover:text-primary">
                              {job.title}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                              {m.missing.length
                                ? `Missing: ${m.missing.join(", ")}`
                                : "All required skills covered"}
                            </div>
                          </div>
                          <MatchBadge score={m.score} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </TabsContent>

              <TabsContent value="gaps">
                <Panel>
                  <SectionTitle eyebrow="Skill-gap analysis" title="Learn these next" />
                  {r.gaps.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No gaps across open roles.</p>
                  ) : (
                    <ul className="space-y-3">
                      {r.gaps.map((g) => (
                        <li key={g.skill} className="rounded-md border border-border p-3 text-sm">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-mono font-medium">{g.skill}</span>
                            <span className="text-xs text-accent">+{g.uplift} avg match</span>
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            Wanted by {g.demand}: {g.jobs.join(", ")}
                          </div>
                          <div className="mt-1 text-xs">{g.hint}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    Uplift is measured by re-running the Job Matching Agent with the skill added.
                  </p>
                </Panel>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </AppShell>
  );
}
