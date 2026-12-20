import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, ChevronDown, Download, Mail, Plus } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Monogram, Panel, ScoreRing, SectionTitle, StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AgentPipeline } from "@/components/agent-pipeline";
import { RANK_WEIGHTS } from "@/lib/agents/ranking-agent";
import { downloadCsv } from "@/lib/api";
import { CATEGORIES, pickQuestions } from "@/lib/aptitude";
import { actions, rankCandidates, STATUS_FLOW, useCompany, useStore } from "@/lib/store";
import type { AptitudeCategory, Candidate, JobType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/hr")({
  head: () => ({
    meta: [
      { title: "Hiring desk — Helix" },
      {
        name: "description",
        content:
          "Post vacancies, review AI-ranked applicants, shortlist, schedule interviews and run aptitude tests.",
      },
      { property: "og:title", content: "Hiring desk — Helix" },
      { property: "og:description", content: "Recruiter workspace." },
    ],
  }),
  component: Hiring,
});

const splitList = (s: string) => [
  ...new Set(
    s
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];

function Hiring() {
  const company = useCompany();
  const jobs = useStore((s) => s.jobs);
  const candidates = useStore((s) => s.candidates);
  const tests = useStore((s) => s.tests);
  const attempts = useStore((s) => s.attempts);
  const mine = useMemo(() => jobs.filter((j) => j.company === company.name), [jobs, company.name]);
  const mineIds = new Set(mine.map((j) => j.id));
  const myCandidates = candidates.filter((c) => mineIds.has(c.jobId));
  const myTests = tests.filter((t) => t.company === company.name);
  const approved = company.status === "Approved";

  const [tab, setTab] = useState("vacancies");
  const [jobId, setJobId] = useState<string>("");
  const [postOpen, setPostOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [sched, setSched] = useState<Candidate | null>(null);
  const activeJob = mine.find((j) => j.id === jobId) ?? mine[0];
  const ranked = useMemo(
    () => (activeJob ? rankCandidates(activeJob, candidates) : []),
    [activeJob, candidates],
  );

  const exportCsv = () => {
    if (!activeJob) return;
    downloadCsv(`${activeJob.title.replace(/\s+/g, "_")}_ranking.csv`, [
      [
        "Rank",
        "Name",
        "College",
        "CGPA",
        "Composite",
        "Skills",
        "Semantic",
        "ATS",
        "Status",
        "Flags",
      ],
      ...ranked.map((r) => [
        String(r.rank),
        r.candidate.name,
        r.candidate.college,
        String(r.candidate.cgpa),
        String(r.composite),
        String(r.parts.skills),
        String(r.parts.semantic),
        String(r.parts.ats),
        r.candidate.status,
        r.flags.join("; "),
      ]),
    ]);
  };
  const emailShortlist = () => {
    if (!activeJob) return;
    const picks = ranked.filter((r) =>
      ["Shortlisted", "Interview", "Offer"].includes(r.candidate.status),
    );
    if (!picks.length) {
      toast.error("Shortlist at least one candidate first.");
      return;
    }
    const body = picks
      .map(
        (r) =>
          `${r.rank}. ${r.candidate.name} (${r.candidate.college}, CGPA ${r.candidate.cgpa}) — score ${r.composite}`,
      )
      .join("\n");
    window.location.href = `mailto:?subject=${encodeURIComponent(`Shortlist: ${activeJob.title}`)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <AppShell allow={["hr"]} title="Hiring desk" subtitle={company.name || "Your company"}>
      {!approved && (
        <p
          className="mb-4 flex items-start gap-2 rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-sm"
          role="status"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <span>
            {company.status === "Rejected"
              ? "Your company request was rejected. Contact the platform admin."
              : "Your company is awaiting admin approval. You can explore the desk, but vacancies can't be posted until it is approved."}
          </span>
        </p>
      )}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ["Open vacancies", mine.filter((j) => j.status === "open").length],
          ["Applicants", myCandidates.length],
          ["Shortlisted", myCandidates.filter((c) => c.status === "Shortlisted").length],
          ["Interviews", myCandidates.filter((c) => c.status === "Interview").length],
        ].map(([l, v]) => (
          <Panel key={l as string}>
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="font-display text-4xl font-bold">{v}</div>
          </Panel>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="vacancies">Vacancies</TabsTrigger>
          <TabsTrigger value="applicants">AI-ranked applicants</TabsTrigger>
          <TabsTrigger value="interviews">Interviews</TabsTrigger>
          <TabsTrigger value="tests">Aptitude tests</TabsTrigger>
        </TabsList>

        <TabsContent value="vacancies" className="mt-4">
          <div className="mb-3 flex justify-end">
            <Button disabled={!approved} onClick={() => setPostOpen(true)}>
              <Plus /> Post vacancy
            </Button>
          </div>
          {mine.length === 0 ? (
            <Panel className="py-12 text-center text-muted-foreground">No vacancies yet.</Panel>
          ) : (
            <div className="space-y-3">
              {mine.map((j) => (
                <Panel key={j.id} className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Monogram text={j.logo} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium break-words">{j.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {j.type} · {j.location} · {j.openings} opening(s) · deadline{" "}
                        {j.deadline || "—"} · {candidates.filter((c) => c.jobId === j.id).length}{" "}
                        applicants
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {j.skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-[10px]"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-[11px]",
                        j.status === "open"
                          ? "border-primary/50 text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {j.status.toUpperCase()}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setJobId(j.id);
                        setTab("applicants");
                      }}
                    >
                      Applicants
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        actions.setJobStatus(j.id, j.status === "open" ? "closed" : "open");
                        toast(j.status === "open" ? "Vacancy closed" : "Vacancy reopened");
                      }}
                    >
                      {j.status === "open" ? "Close" : "Reopen"}
                    </Button>
                  </div>
                </Panel>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="applicants" className="mt-4">
          {mine.length === 0 ? (
            <Panel className="py-12 text-center text-muted-foreground">
              Post a vacancy to start receiving ranked applicants.
            </Panel>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <Select value={activeJob?.id ?? ""} onValueChange={setJobId}>
                  <SelectTrigger className="w-full sm:w-72" aria-label="Vacancy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {mine.map((j) => (
                      <SelectItem key={j.id} value={j.id}>
                        {j.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={exportCsv} disabled={!ranked.length}>
                  <Download /> CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={emailShortlist}
                  disabled={!ranked.length}
                >
                  <Mail /> Email shortlist
                </Button>
              </div>
              <Panel className="mb-4">
                <AgentPipeline
                  animate={false}
                  runs={[
                    {
                      id: "matching",
                      name: "Candidate Ranking Agent",
                      ms: 1,
                      summary: `${ranked.length} applicant(s) ranked for ${activeJob?.title}`,
                      lines: [
                        `Score = skills ${RANK_WEIGHTS.skills * 100}% + semantic fit ${RANK_WEIGHTS.semantic * 100}% + ATS ${RANK_WEIGHTS.ats * 100}% + CGPA ${RANK_WEIGHTS.cgpa * 100}%`,
                        "Flags highlight CGPA cut-off misses, missing core skills and unreadable resumes.",
                        "Ranking suggests an order. The hiring decision stays with you.",
                      ],
                    },
                  ]}
                />
              </Panel>
              {ranked.length === 0 ? (
                <Panel className="py-12 text-center text-muted-foreground">
                  No applicants yet.
                </Panel>
              ) : (
                <ol className="space-y-3">
                  {ranked.map((r) => {
                    const c = r.candidate;
                    const att = attempts.find(
                      (a) =>
                        a.studentName === c.name &&
                        tests.some((t) => t.id === a.testId && t.jobId === c.jobId),
                    );
                    const next = STATUS_FLOW[c.status];
                    return (
                      <li key={c.id}>
                        <Panel className="animate-rise">
                          <div className="flex flex-wrap items-center gap-4">
                            <span className="grid size-9 place-items-center rounded-md bg-secondary font-display font-bold">
                              {r.rank}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium">{c.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {c.college} · {c.branch} · CGPA {c.cgpa}
                                {att ? ` · test ${att.percent}%` : ""}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {r.matched.map((s) => (
                                  <span
                                    key={s}
                                    className="rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary"
                                  >
                                    {s}
                                  </span>
                                ))}
                                {r.missing.map((s) => (
                                  <span
                                    key={s}
                                    className="rounded-sm bg-destructive/10 px-1.5 py-0.5 font-mono text-[10px] text-destructive"
                                  >
                                    no {s}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <ScoreRing value={r.composite} size={64} stroke={6} />
                            <StatusPill status={c.status} />
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={next.length === 0 && c.status !== "Shortlisted"}
                                >
                                  Actions <ChevronDown />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {next.map((s) => (
                                  <DropdownMenuItem
                                    key={s}
                                    onClick={() => {
                                      if (s === "Interview") setSched(c);
                                      else {
                                        actions.setCandidateStatus(c.id, s);
                                        toast.success(`${c.name} → ${s}`);
                                      }
                                    }}
                                  >
                                    {s === "Interview" ? "Schedule interview…" : `Move to ${s}`}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          {r.flags.length > 0 && (
                            <p className="mt-2 flex items-center gap-1 text-xs text-warn">
                              <AlertTriangle className="size-3" />
                              {r.flags.join(" · ")}
                            </p>
                          )}
                          <details className="mt-2 text-xs text-muted-foreground">
                            <summary className="cursor-pointer">
                              Why rank {r.rank}? Composite {r.composite}
                            </summary>
                            <ul className="mt-2 space-y-1">
                              {r.reasons.map((x, i) => (
                                <li key={i}>› {x}</li>
                              ))}
                            </ul>
                          </details>
                        </Panel>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="interviews" className="mt-4">
          {myCandidates.filter((c) => c.interviewAt).length === 0 ? (
            <Panel className="py-12 text-center text-muted-foreground">
              No interviews scheduled. Shortlist a candidate, then choose “Schedule interview”.
            </Panel>
          ) : (
            <div className="space-y-3">
              {myCandidates
                .filter((c) => c.interviewAt)
                .sort((a, b) => a.interviewAt!.localeCompare(b.interviewAt!))
                .map((c) => (
                  <Panel key={c.id} className="flex flex-wrap items-center gap-4">
                    <CalendarClock className="size-5 text-accent" />
                    <div className="flex-1">
                      <div className="font-medium">
                        {c.name} · {jobs.find((j) => j.id === c.jobId)?.title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(c.interviewAt!).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}{" "}
                        · {c.interviewMode}
                        {c.interviewLocation ? ` · ${c.interviewLocation}` : ""}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        actions.setCandidateStatus(c.id, "Offer");
                        toast.success("Offer extended");
                      }}
                    >
                      Make offer
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        actions.cancelInterview(c.id);
                        toast("Interview cancelled");
                      }}
                    >
                      Cancel
                    </Button>
                  </Panel>
                ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="tests" className="mt-4">
          <div className="mb-3 flex justify-end">
            <Button disabled={!approved} onClick={() => setTestOpen(true)}>
              <Plus /> Create test
            </Button>
          </div>
          {myTests.length === 0 ? (
            <Panel className="py-12 text-center text-muted-foreground">
              No tests yet. Create one from the question bank.
            </Panel>
          ) : (
            <div className="space-y-3">
              {myTests.map((t) => {
                const rs = attempts
                  .filter((a) => a.testId === t.id)
                  .sort((a, b) => b.percent - a.percent);
                return (
                  <Panel key={t.id}>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex-1">
                        <div className="font-medium">{t.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {t.questions.length} questions · {t.durationMin} min · {rs.length}{" "}
                          attempt(s)
                          {rs.length
                            ? ` · avg ${Math.round(rs.reduce((a, r) => a + r.percent, 0) / rs.length)}%`
                            : ""}
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => actions.toggleTest(t.id)}>
                        {t.open ? "Close" : "Reopen"}
                      </Button>
                    </div>
                    {rs.length > 0 && (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[320px] text-sm">
                          <thead className="text-left text-xs text-muted-foreground">
                            <tr>
                              <th className="py-1">Candidate</th>
                              <th>Score</th>
                              <th>Time</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rs.map((r) => (
                              <tr key={r.id} className="border-t border-border">
                                <td className="py-1.5">{r.studentName}</td>
                                <td className="font-mono">
                                  {r.correct}/{r.total} · {r.percent}%
                                </td>
                                <td className="text-muted-foreground">
                                  {Math.round(r.secondsUsed / 60)} min
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <PostJobDialog open={postOpen} onOpenChange={setPostOpen} />
      <TestDialog
        open={testOpen}
        onOpenChange={setTestOpen}
        jobs={mine.map((j) => ({ id: j.id, title: j.title }))}
      />
      <ScheduleDialog cand={sched} onClose={() => setSched(null)} />
      <p className="mt-8 text-xs text-muted-foreground">
        Looking for your company details?{" "}
        <Link to="/profile" className="text-primary">
          Company profile
        </Link>
        . Emailing opens your mail app with the shortlist — resumes can't be attached until the
        backend exists.
      </p>
    </AppShell>
  );
}

function PostJobDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const blank = {
    title: "",
    location: "",
    type: "Full-time" as JobType,
    salary: "",
    skills: "",
    nice: "",
    description: "",
    openings: "1",
    minCgpa: "",
    years: "",
    deadline: "",
    remote: false,
  };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const set =
    (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });
  const submit = () => {
    const skills = splitList(f.skills);
    if (f.title.trim().length < 3) {
      setErr("Enter a job title.");
      return;
    }
    if (skills.length === 0) {
      setErr("List at least one required skill, separated by commas.");
      return;
    }
    if (f.description.trim().length < 20) {
      setErr("Describe the role in at least a sentence.");
      return;
    }
    const years = splitList(f.years)
      .map(Number)
      .filter((n) => n > 2000);
    actions.postJob({
      title: f.title.trim(),
      location: f.location.trim() || "Remote",
      remote: f.remote,
      type: f.type,
      salary: f.salary.trim() || "Not disclosed",
      skills,
      niceToHave: splitList(f.nice),
      description: f.description.trim(),
      openings: Math.max(1, Number(f.openings) || 1),
      minCgpa: f.minCgpa ? Number(f.minCgpa) : null,
      eligibleYears: years,
      deadline: f.deadline,
    });
    toast.success("Vacancy posted — students can see it now");
    setF(blank);
    setErr("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Post a vacancy</DialogTitle>
          <DialogDescription>
            Required skills drive matching and ranking, so list them precisely.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pj-title">Title</Label>
            <Input id="pj-title" value={f.title} onChange={set("title")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-loc">Location</Label>
            <Input id="pj-loc" value={f.location} onChange={set("location")} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v as JobType })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["Full-time", "Internship", "Contract"].map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-sal">Salary</Label>
            <Input id="pj-sal" value={f.salary} onChange={set("salary")} placeholder="₹8–12 LPA" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-open">Openings</Label>
            <Input id="pj-open" inputMode="numeric" value={f.openings} onChange={set("openings")} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pj-sk">Required skills (comma separated)</Label>
            <Input
              id="pj-sk"
              value={f.skills}
              onChange={set("skills")}
              placeholder="React, TypeScript, REST"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pj-nice">Nice to have</Label>
            <Input id="pj-nice" value={f.nice} onChange={set("nice")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-cg">Min CGPA</Label>
            <Input id="pj-cg" inputMode="decimal" value={f.minCgpa} onChange={set("minCgpa")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-yr">Eligible batches</Label>
            <Input id="pj-yr" value={f.years} onChange={set("years")} placeholder="2026, 2027" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pj-dl">Deadline</Label>
            <Input id="pj-dl" type="date" value={f.deadline} onChange={set("deadline")} />
          </div>
          <label className="flex items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              checked={f.remote}
              onChange={(e) => setF({ ...f, remote: e.target.checked })}
            />{" "}
            Remote friendly
          </label>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pj-d">Description</Label>
            <Textarea id="pj-d" rows={4} value={f.description} onChange={set("description")} />
          </div>
        </div>
        {err && (
          <p role="alert" className="text-sm text-destructive">
            {err}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Post vacancy</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TestDialog({
  open,
  onOpenChange,
  jobs,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  jobs: { id: string; title: string }[];
}) {
  const [title, setTitle] = useState("");
  const [job, setJob] = useState("none");
  const [mins, setMins] = useState("15");
  const [counts, setCounts] = useState<Record<AptitudeCategory, string>>({
    Quantitative: "3",
    Logical: "3",
    Verbal: "2",
    Technical: "4",
  });
  const submit = () => {
    const per = Object.fromEntries(
      CATEGORIES.map((c) => [c, Math.max(0, Math.min(8, Number(counts[c]) || 0))]),
    ) as Record<AptitudeCategory, number>;
    const questions = pickQuestions(per);
    if (title.trim().length < 3) {
      toast.error("Give the test a title.");
      return;
    }
    if (questions.length === 0) {
      toast.error("Choose at least one question.");
      return;
    }
    actions.createTest({
      title: title.trim(),
      jobId: job === "none" ? null : job,
      durationMin: Math.max(5, Number(mins) || 15),
      questions,
    });
    toast.success(`Test created with ${questions.length} questions`);
    setTitle("");
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create aptitude test</DialogTitle>
          <DialogDescription>
            Questions come from the built-in practice bank (max 8 per category).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="t-title">Title</Label>
            <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Linked vacancy</Label>
              <Select value={job} onValueChange={setJob}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {jobs.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-min">Minutes</Label>
              <Input
                id="t-min"
                inputMode="numeric"
                value={mins}
                onChange={(e) => setMins(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {CATEGORIES.map((c) => (
              <div key={c} className="space-y-1.5">
                <Label htmlFor={`tc-${c}`}>{c}</Label>
                <Input
                  id={`tc-${c}`}
                  inputMode="numeric"
                  value={counts[c]}
                  onChange={(e) => setCounts({ ...counts, [c]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Create test</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ScheduleDialog({ cand, onClose }: { cand: Candidate | null; onClose: () => void }) {
  const [when, setWhen] = useState("");
  const [mode, setMode] = useState<"online" | "in-person" | "phone">("online");
  const [loc, setLoc] = useState("");
  const submit = () => {
    if (!cand) return;
    if (!when || new Date(when).getTime() < Date.now()) {
      toast.error("Pick a date and time in the future.");
      return;
    }
    actions.scheduleInterview(cand.id, when, mode, loc);
    toast.success(`Interview scheduled with ${cand.name}`);
    setWhen("");
    setLoc("");
    onClose();
  };
  return (
    <Dialog open={!!cand} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule interview</DialogTitle>
          <DialogDescription>{cand?.name} will be notified in their workspace.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="iv-when">Date and time</Label>
            <Input
              id="iv-when"
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Mode</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="in-person">In person</SelectItem>
                <SelectItem value="phone">Phone</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="iv-loc">Link or location</Label>
            <Input id="iv-loc" value={loc} onChange={(e) => setLoc(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Schedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
