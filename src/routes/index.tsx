import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarCheck,
  FileSearch,
  GraduationCap,
  ScanLine,
  Shield,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { Logo, MatchBadge, ScoreRing } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Helix — Get hired for what you can actually do" },
      {
        name: "description",
        content:
          "Helix reads your resume like a recruiter, scores it transparently, and matches you to roles where your skills already fit.",
      },
      { property: "og:title", content: "Helix — AI Placement & Recruitment Portal" },
      {
        property: "og:description",
        content:
          "Transparent ATS scoring, skill-gap analysis and campus hiring tools for students, recruiters and placement cells.",
      },
    ],
  }),
  component: Landing,
});

const words = ["can do.", "will learn.", "have built."];
const companies = [
  "Lumen Labs",
  "Quanta Pay",
  "Northwind AI",
  "Orbital Commerce",
  "Stratus Systems",
  "Pulse Health",
  "Kite Studio",
  "Ironbridge Tech",
];

function Landing() {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setW((x) => (x + 1) % words.length), 2600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="overflow-x-hidden">
      {/* NAV */}
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">
              How it works
            </a>
            <a href="#agents" className="hover:text-foreground">
              AI agents
            </a>
            <a href="#roles" className="hover:text-foreground">
              For teams
            </a>
            <a href="#preview" className="hover:text-foreground">
              Product
            </a>
            <Link to="/about" className="hover:text-foreground">
              About
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="grain relative min-h-screen bg-grid pt-28">
        <div className="pointer-events-none absolute -right-40 top-20 size-[40rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 bottom-0 size-[30rem] rounded-full bg-accent/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-20 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div className="animate-rise">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 font-mono text-xs text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Placement season
              2026–27 · now open
            </div>
            <h1 className="text-[clamp(3rem,8vw,7rem)] font-extrabold leading-[0.88]">
              Get hired for
              <br />
              what you
              <br />
              <span key={w} className="inline-block animate-rise text-signal">
                {words[w]}
              </span>
            </h1>
            <p className="mt-8 max-w-lg text-lg text-muted-foreground">
              Helix reads your resume the way a recruiter would, explains every point of your score,
              and puts you in front of roles where your skills already fit.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-6 text-base shadow-glow">
                <Link to="/register">
                  Analyse my resume <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
                <Link to="/login">Explore with sample data</Link>
              </Button>
            </div>
            <dl className="mt-14 grid max-w-md grid-cols-3 gap-6 border-t border-border pt-6">
              {[
                ["6", "score signals"],
                ["5", "AI agents"],
                ["100%", "explainable"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="font-display text-3xl font-bold">{n}</dt>
                  <dd className="text-xs text-muted-foreground">{l}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Orbit visual */}
          <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-hidden>
            <div className="absolute inset-0 animate-orbit rounded-full border border-dashed border-border" />
            <div className="absolute inset-[14%] animate-orbit-rev rounded-full border border-primary/30" />
            <div className="absolute inset-[30%] rounded-full border border-accent/30" />
            <div className="absolute inset-0 grid place-items-center">
              <div className="rounded-full bg-background p-4 shadow-glow">
                <ScoreRing value={86} size={170} label="ATS score" />
              </div>
            </div>
            <FloatChip
              className="left-0 top-[12%]"
              delay="0s"
              title="Frontend Engineer I"
              sub="Lumen Labs"
              score={92}
            />
            <FloatChip
              className="right-0 top-[30%]"
              delay="1.2s"
              title="Full-stack SDE"
              sub="Orbital Commerce"
              score={84}
            />
            <FloatChip
              className="bottom-[8%] left-[6%]"
              delay="2.4s"
              title="Data Analyst Intern"
              sub="Pulse Health"
              score={77}
            />
            <div
              className="absolute bottom-[22%] right-[2%] animate-float rounded-md border border-accent/40 bg-card px-3 py-2 font-mono text-xs"
              style={{ animationDelay: "0.6s" }}
            >
              <span className="text-accent">missing:</span> Docker, AWS
            </div>
          </div>
        </div>

        {/* marquee */}
        <div className="relative border-y border-border bg-ink/60 py-4">
          <div className="flex w-max animate-marquee gap-12 font-display text-xl text-muted-foreground">
            {[...companies, ...companies].map((c, i) => (
              <span key={i} className="flex items-center gap-12">
                {c}
                <span className="text-primary">✦</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* HOW — editorial paper section */}
      <section id="how" className="bg-paper text-paper-foreground">
        <div className="mx-auto max-w-7xl px-5 py-24">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.25em] text-paper-muted">
                The method
              </div>
              <h2 className="mt-3 text-5xl font-extrabold leading-[0.95] md:text-6xl">
                No black boxes.
                <br />
                Just signal.
              </h2>
              <p className="mt-6 max-w-sm text-paper-muted">
                Every score Helix gives you can be traced to a line in your resume and a requirement
                in a job post.
              </p>
            </div>
            <ol className="grid gap-px overflow-hidden rounded-lg border border-paper-foreground/15 bg-paper-foreground/15 md:grid-cols-3">
              {[
                {
                  icon: ScanLine,
                  t: "Parse",
                  d: "Upload a PDF or DOCX. Sections, skills and achievements are extracted into a structured profile.",
                },
                {
                  icon: Target,
                  t: "Score",
                  d: "Six weighted signals — keywords, structure, impact, verbs, readability, length — each with its own reasoning.",
                },
                {
                  icon: Sparkles,
                  t: "Match",
                  d: "Roles are ranked by skill overlap, with the exact gaps you'd need to close to qualify.",
                },
              ].map((s, i) => (
                <li
                  key={s.t}
                  className="group bg-paper p-7 transition-colors hover:bg-paper-foreground hover:text-paper"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm">0{i + 1}</span>
                    <s.icon className="size-6 transition-transform group-hover:rotate-12" />
                  </div>
                  <h3 className="mt-16 text-3xl font-bold">{s.t}</h3>
                  <p className="mt-3 text-sm opacity-75">{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* PREVIEW */}
      <section id="agents" className="mx-auto max-w-7xl px-5 py-24">
        <div className="font-mono text-xs uppercase tracking-[0.25em] text-primary">
          Under the hood
        </div>
        <h2 className="mt-3 max-w-3xl text-4xl font-bold md:text-5xl">
          Five AI agents, one transparent pipeline.
        </h2>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          They share a skill ontology and run on your device with classical NLP — rules, TF-IDF and
          cosine similarity. Every number comes with the reasons behind it, and no resume is
          uploaded anywhere.
        </p>
        <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {[
            [
              "Resume Parsing",
              "Sections, contact, education, experience and projects from PDF, DOCX or text.",
            ],
            [
              "Skill Extraction",
              "Alias-aware skills with confidence, evidence and inferred skills.",
            ],
            [
              "ATS Analysis",
              "Six-signal score, structural checks and tips ranked by points gained.",
            ],
            ["Job Matching", "Match %, missing and related skills, eligibility and reasons."],
            ["Candidate Ranking", "HR sees applicants ranked by a published formula, with flags."],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-lg border border-border bg-card p-5">
              <span className="grid size-8 place-items-center rounded-md bg-primary font-mono text-sm text-primary-foreground">
                {i + 1}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="preview" className="relative mx-auto max-w-7xl px-5 py-24">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <h2 className="max-w-2xl text-4xl font-bold md:text-5xl">
            A cockpit for your <span className="text-primary">career trajectory.</span>
          </h2>
          <Button asChild variant="outline">
            <Link to="/login">
              Open the student demo <ArrowUpRight />
            </Link>
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-6 md:grid-rows-2">
          <div className="rounded-lg border border-border bg-card p-6 md:col-span-2 md:row-span-2">
            <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Resume health
            </div>
            <div className="my-8 grid place-items-center">
              <ScoreRing value={81} size={180} label="ATS" />
            </div>
            {[
              ["Keywords", 78],
              ["Structure", 100],
              ["Impact", 80],
              ["Verbs", 83],
            ].map(([l, v]) => (
              <div key={l} className="mb-3">
                <div className="mb-1 flex justify-between text-xs">
                  <span>{l}</span>
                  <span className="font-mono">{v}</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${v}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-primary p-6 text-primary-foreground md:col-span-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-xs uppercase tracking-widest opacity-70">
                  Top match today
                </div>
                <div className="mt-2 font-display text-3xl font-bold">Frontend Engineer I</div>
                <div className="opacity-70">Lumen Labs · Bengaluru · ₹14–18 LPA</div>
              </div>
              <span className="font-display text-6xl font-extrabold">92</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {["React", "TypeScript", "CSS", "REST"].map((s) => (
                <span
                  key={s}
                  className="rounded-sm bg-primary-foreground px-2 py-1 font-mono text-xs text-primary"
                >
                  ✓ {s}
                </span>
              ))}
              <span className="rounded-sm border border-primary-foreground/40 px-2 py-1 font-mono text-xs">
                + Next.js
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-6 md:col-span-2">
            <FileSearch className="size-5 text-accent" />
            <div className="mt-4 font-semibold">Add 3 metrics</div>
            <p className="mt-1 text-sm text-muted-foreground">
              Quantified bullets lift your impact score by up to 20 points.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-6 md:col-span-2">
            <div className="flex items-center justify-between">
              <span className="text-sm">Pipeline</span>
              <MatchBadge score={84} />
            </div>
            <div className="mt-4 flex gap-1">
              {["bg-primary", "bg-primary", "bg-primary", "bg-accent", "bg-muted"].map((c, i) => (
                <div key={i} className={cn("h-2 flex-1 rounded-full", c)} />
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Orbital Commerce → Interview on Oct 29
            </p>
          </div>
        </div>
      </section>

      {/* ROLES */}
      <section id="roles" className="border-t border-border bg-ink">
        <div className="mx-auto max-w-7xl px-5 py-24">
          <h2 className="text-4xl font-bold md:text-5xl">
            One platform.
            <br />
            <span className="text-muted-foreground">Four points of view.</span>
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: GraduationCap,
                t: "Students",
                d: "Resume lab, matches, skill gaps and application tracking.",
                tone: "text-primary",
              },
              {
                icon: Building2,
                t: "Recruiters",
                d: "Ranked candidates, shortlisting and interview scheduling.",
                tone: "text-accent",
              },
              {
                icon: CalendarCheck,
                t: "Placement cells",
                d: "Drives, job fairs, registrations, attendance and reports.",
                tone: "text-sky",
              },
              {
                icon: Shield,
                t: "Admins",
                d: "Users, company approvals, permissions and analytics.",
                tone: "text-warn",
              },
            ].map((r, i) => (
              <Link
                key={r.t}
                to="/login"
                className="group relative overflow-hidden rounded-lg border border-border p-6 transition-transform hover:-translate-y-1 hover:border-foreground/40"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <r.icon className={cn("size-8", r.tone)} />
                <h3 className="mt-10 text-2xl font-bold">{r.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{r.d}</p>
                <ArrowUpRight className="absolute right-5 top-5 size-5 opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-signal text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 py-20 md:flex-row md:items-end">
          <h2 className="text-5xl font-extrabold leading-[0.9] md:text-7xl">
            Your next role
            <br />
            is a match away.
          </h2>
          <div className="flex gap-3">
            <Button asChild size="lg" variant="secondary" className="h-12">
              <Link to="/register">Create account</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <Link to="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground">
        <Logo className="text-base" />
        <span className="flex flex-wrap items-center gap-4">
          <Users className="size-4" />
          <BarChart3 className="size-4" /> Final-year CSE project ·{" "}
          <Link to="/about" className="underline-offset-4 hover:underline">
            About &amp; team
          </Link>{" "}
          · sample data is fictional
        </span>
      </footer>
    </div>
  );
}

function FloatChip({
  className,
  delay,
  title,
  sub,
  score,
}: {
  className: string;
  delay: string;
  title: string;
  sub: string;
  score: number;
}) {
  return (
    <div
      className={cn(
        "absolute animate-float rounded-lg border border-border bg-card/90 p-3 shadow-2xl backdrop-blur",
        className,
      )}
      style={{ animationDelay: delay }}
    >
      <div className="text-sm font-semibold">{title}</div>
      <div className="mb-2 text-xs text-muted-foreground">{sub}</div>
      <MatchBadge score={score} />
    </div>
  );
}
