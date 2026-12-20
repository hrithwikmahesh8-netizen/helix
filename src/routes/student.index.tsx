import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  Area,
  AreaChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ClipboardCheck,
  FileUp,
  Flame,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  MatchBadge,
  Monogram,
  Panel,
  ScoreRing,
  SectionTitle,
  StatusPill,
} from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useMyApplications, useStore } from "@/lib/store";
import { demoAtsHistory } from "@/lib/demo-data";
import { rankJobsForStudent } from "@/lib/agents/matching-agent";
import { skillGapReport } from "@/lib/agents/gap-agent";
import { impliedBy } from "@/lib/agents/ontology";
import type { ApplicationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/student/")({
  head: () => ({
    meta: [
      { title: "Student overview — Helix" },
      {
        name: "description",
        content: "Your ATS score, matches, applications and skill gaps at a glance.",
      },
      { property: "og:title", content: "Student overview — Helix" },
      { property: "og:description", content: "Track your placement journey." },
    ],
  }),
  component: StudentDashboard,
});

const stages: ApplicationStatus[] = ["Applied", "Screening", "Shortlisted", "Interview", "Offer"];
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const AREAS: [string, string[]][] = [
  ["Frontend", ["React", "TypeScript", "CSS", "HTML", "Tailwind"]],
  ["Backend", ["Node.js", "Express", "MySQL", "REST", "SQL"]],
  ["Data/ML", ["Python", "Pandas", "Machine Learning", "SQL", "NLP"]],
  ["DevOps", ["Docker", "AWS", "Linux", "Git", "CI/CD"]],
  ["CS core", ["Data Structures", "Algorithms", "OOP", "Java", "C++"]],
];

function StudentDashboard() {
  const profile = useStore((s) => s.profile);
  const jobs = useStore((s) => s.jobs);
  const demo = useStore((s) => s.demo);
  const lastAts = useStore((s) => s.lastAts);
  const tests = useStore((s) => s.tests);
  const attempts = useStore((s) => s.attempts);
  const key = useStore((s) => s.accountKey);
  const applications = useMyApplications();

  const ranked = useMemo(
    () =>
      rankJobsForStudent(
        profile,
        jobs.filter((j) => j.status === "open"),
      ),
    [profile, jobs],
  );
  const { gaps } = useMemo(() => skillGapReport(profile, jobs, 5), [profile, jobs]);
  const radar = useMemo(() => {
    const have = new Set(profile.skills.flatMap((s) => [s, ...impliedBy(s)]));
    return AREAS.map(([k, set]) => ({
      k,
      v: Math.round((set.filter((s) => have.has(s)).length / set.length) * 100),
    }));
  }, [profile.skills]);

  const first = profile.name.split(" ")[0] || "there";
  const history = demo
    ? demoAtsHistory.map((p, i, a) =>
        i === a.length - 1 && lastAts != null ? { ...p, score: lastAts } : p,
      )
    : [];
  const upcoming = applications.filter((a) => a.interviewAt && a.status === "Interview");
  const pendingTests = tests.filter(
    (t) =>
      t.open &&
      !attempts.some((a) => a.testId === t.id && a.studentKey === (key ?? "demo:student")),
  );
  const noSkills = profile.skills.length === 0;

  return (
    <AppShell
      allow={["student"]}
      title={`${greeting()}, ${first}`}
      subtitle={
        profile.branch
          ? `${profile.branch} · Class of ${profile.gradYear}`
          : "Let's set up your profile"
      }
    >
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="grain relative min-w-0 overflow-hidden lg:col-span-5">
          <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-primary/15 blur-3xl" />
          {lastAts == null ? (
            <div className="relative flex flex-col items-start gap-4">
              <ScoreRing value={0} size={130} label="ATS score" />
              <p className="text-sm text-muted-foreground">
                You haven't analysed a resume yet. Upload a PDF, DOCX or paste text — five AI agents
                will parse, score and match it in under a second.
              </p>
              <Button asChild size="sm">
                <Link to="/student/resume">
                  <FileUp /> Analyse my resume
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-6">
                <ScoreRing value={lastAts} size={150} label="ATS score" />
                <div className="min-w-0">
                  {history.length > 1 && (
                    <div className="flex items-center gap-1 font-mono text-xs text-primary">
                      <TrendingUp className="size-3" />{" "}
                      {lastAts - history[0]!.score >= 0 ? "+" : ""}
                      {lastAts - history[0]!.score} since {history[0]!.month}
                    </div>
                  )}
                  <p className="mt-2 text-sm text-muted-foreground">
                    {lastAts >= 80
                      ? "Strong resume. Fine-tune it per role."
                      : lastAts >= 60
                        ? "Close. The resume lab lists the fastest fixes."
                        : "Needs work — start with the top tip in the resume lab."}
                  </p>
                  <Button asChild size="sm" className="mt-4">
                    <Link to="/student/resume">
                      Open resume lab <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </div>
              {history.length > 1 && (
                <div className="relative mt-6 h-28 min-w-0" aria-hidden>
                  <ResponsiveContainer>
                    <AreaChart data={history} margin={{ left: -30, right: 0, top: 5, bottom: 0 }}>
                      <defs>
                        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0" stopColor="var(--primary)" stopOpacity={0.5} />
                          <stop offset="1" stopColor="var(--primary)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="month"
                        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis hide domain={[40, 100]} />
                      <Tooltip
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 6,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="var(--primary)"
                        strokeWidth={2}
                        fill="url(#g)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          )}
        </Panel>

        <div className="grid min-w-0 grid-cols-2 gap-4 lg:col-span-7">
          {[
            {
              l: "Active applications",
              v: applications.filter((a) => a.status !== "Rejected").length,
              c: "text-foreground",
            },
            {
              l: "Interviews",
              v: applications.filter((a) => a.status === "Interview").length,
              c: "text-accent",
            },
            {
              l: "Matches above 70%",
              v: ranked.filter((x) => x.match.score >= 70).length,
              c: "text-primary",
            },
            { l: "Profile skills", v: profile.skills.length, c: "text-sky" },
          ].map((s) => (
            <Panel key={s.l} className="flex flex-col justify-between">
              <span className="text-sm text-muted-foreground">{s.l}</span>
              <span className={cn("font-display text-5xl font-bold", s.c)}>{s.v}</span>
            </Panel>
          ))}
        </div>

        {(upcoming.length > 0 || pendingTests.length > 0) && (
          <Panel className="lg:col-span-12">
            <SectionTitle eyebrow="Coming up" title="Needs your attention" />
            <div className="grid gap-3 md:grid-cols-2">
              {upcoming.map((a) => {
                const j = jobs.find((x) => x.id === a.jobId);
                return (
                  <Link
                    key={a.id}
                    to="/student/applications"
                    className="flex items-center gap-3 rounded-md border border-accent/40 p-3 hover:bg-accent/5"
                  >
                    <CalendarClock className="size-5 text-accent" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">Interview · {j?.company}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(a.interviewAt!).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}{" "}
                        · {a.interviewMode ?? "online"}
                      </div>
                    </div>
                  </Link>
                );
              })}
              {pendingTests.slice(0, 2).map((t) => (
                <Link
                  key={t.id}
                  to="/student/tests"
                  className="flex items-center gap-3 rounded-md border border-primary/40 p-3 hover:bg-primary/5"
                >
                  <ClipboardCheck className="size-5 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{t.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.questions.length} questions · {t.durationMin} min
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </Panel>
        )}

        <Panel className="lg:col-span-7">
          <SectionTitle
            eyebrow="Ranked for you"
            title="Job recommendations"
            action={
              <Button asChild variant="ghost" size="sm">
                <Link to="/student/jobs">
                  All jobs <ArrowUpRight />
                </Link>
              </Button>
            }
          />
          {noSkills ? (
            <p className="py-6 text-sm text-muted-foreground">
              Add skills to your{" "}
              <Link to="/profile" className="text-primary">
                profile
              </Link>{" "}
              or import them from a resume to get ranked matches.
            </p>
          ) : ranked.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">No open vacancies right now.</p>
          ) : (
            <ul className="divide-y divide-border">
              {ranked.slice(0, 5).map(({ job, match: m }) => (
                <li key={job.id}>
                  <Link
                    to="/student/jobs"
                    search={{ job: job.id }}
                    className="group flex items-center gap-4 py-3"
                  >
                    <Monogram text={job.logo} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium group-hover:text-primary">
                        {job.title}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {job.company} · {job.location} · {job.salary}
                      </div>
                    </div>
                    <div className="hidden w-28 sm:block">
                      <div className="h-1.5 rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-[width]"
                          style={{ width: `${m.score}%` }}
                        />
                      </div>
                    </div>
                    <MatchBadge score={m.score} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="lg:col-span-5">
          <SectionTitle eyebrow="Coverage" title="Skill shape" />
          <div className="h-56" aria-hidden>
            <ResponsiveContainer>
              <RadarChart data={radar} outerRadius="75%">
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis
                  dataKey="k"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <Radar dataKey="v" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.35} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2">
            <div className="mb-2 flex items-center gap-1 text-sm font-medium">
              <Flame className="size-4 text-accent" /> Highest-impact gaps
            </div>
            {gaps.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {noSkills
                  ? "Add skills to see which ones to learn next."
                  : "No gaps across open roles. Impressive."}
              </p>
            ) : (
              <ul className="space-y-2">
                {gaps.slice(0, 4).map((g) => (
                  <li
                    key={g.skill}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-sm border border-accent/30 px-3 py-2 text-sm"
                    title={g.hint}
                  >
                    <span className="font-mono">{g.skill}</span>
                    <span className="text-xs text-muted-foreground">
                      wanted by {g.demand} ·{" "}
                      <span className="text-accent">+{g.uplift} avg match</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-12">
          <SectionTitle
            eyebrow="Pipeline"
            title="Application progress"
            action={
              <Button asChild variant="ghost" size="sm">
                <Link to="/student/applications">
                  History <ArrowUpRight />
                </Link>
              </Button>
            }
          />
          {applications.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              No applications yet —{" "}
              <Link to="/student/jobs" className="text-primary">
                find a match
              </Link>
              .
            </p>
          ) : (
            <div className="space-y-4">
              {applications.slice(0, 4).map((a) => {
                const job = jobs.find((j) => j.id === a.jobId);
                const idx = stages.indexOf(a.status);
                return (
                  <div key={a.id} className="grid items-center gap-3 md:grid-cols-[220px_1fr_auto]">
                    <div className="truncate">
                      <span className="font-medium">{job?.title}</span>{" "}
                      <span className="text-xs text-muted-foreground">· {job?.company}</span>
                    </div>
                    <div className="flex gap-1">
                      {stages.map((s, k) => (
                        <div
                          key={s}
                          title={s}
                          className={cn(
                            "h-2 flex-1 rounded-full transition-colors",
                            a.status === "Rejected"
                              ? "bg-destructive/30"
                              : k < idx
                                ? "bg-primary"
                                : k === idx
                                  ? "bg-accent"
                                  : "bg-muted",
                          )}
                        />
                      ))}
                    </div>
                    <StatusPill status={a.status} />
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
