import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About the project — Helix" },
      {
        name: "description",
        content:
          "AI-Based Smart Placement & Recruitment Portal — final-year project, Department of Computer Science & Engineering. Team, problem, objectives, method and future scope.",
      },
      { property: "og:title", content: "About — AI-Based Smart Placement & Recruitment Portal" },
      {
        property: "og:description",
        content:
          "Final-year CSE project: resume analysis, ATS scoring and intelligent job matching.",
      },
    ],
  }),
  component: About,
});

const team = [
  ["Farhana Shaji", "FS"],
  ["Pranav Reji", "PR"],
  ["Anandha Krishnan", "AK"],
  ["Hrithwik M", "HM"],
] as const;
const colors = [
  "bg-sky text-ink",
  "bg-accent text-accent-foreground",
  "bg-primary text-primary-foreground",
  "bg-warn text-ink",
];

const agents = [
  [
    "Resume Parsing",
    "Reads PDF/DOCX/TXT, rebuilds lines, splits sections and extracts contact details, education, experience and projects using rule-based NLP.",
  ],
  [
    "Skill Extraction",
    "Scans against a ~100-skill ontology with aliases, scores confidence from where a skill is evidenced, and infers implied skills.",
  ],
  [
    "ATS Analysis",
    "Scores keyword fit, structure, quantified impact, action verbs, readability and length, then converts weaknesses into ranked tips.",
  ],
  [
    "Job Matching",
    "Combines skill coverage (with related-skill credit) and ontology-expanded TF-IDF cosine similarity into a match percentage with reasons and eligibility.",
  ],
  [
    "Candidate Ranking",
    "Ranks a vacancy's applicants by skills, semantic fit, ATS score and CGPA, with flags and an explanation for every rank.",
  ],
];
const problems = [
  "Manual job hunting across many portals",
  "No feedback on why an ATS rejects a resume",
  "Keyword-only screening misses real skill fit",
  "No ATS-friendly resume builder",
  "Placement records scattered across sheets and emails",
  "No single platform connecting students, companies and the placement cell",
];
const lit = [
  [
    "2023",
    "A Hybrid Resume Parser and Matcher using RegEx and NER",
    "G. M. GR, S. Abhi, R. Agarwal",
  ],
  [
    "2023",
    "Job Vacancy Ranking with Sentence Embeddings, Keywords, and Named Entities",
    "N. Vanetik, G. Kogan",
  ],
  ["2024", "Resume Ranking and Shortlisting with DistilBERT and XLM", "A. Mukherjee"],
  [
    "2024",
    "Towards Smarter Hiring: Resume Parsing and Ranking with YOLOv5 and DistilBERT",
    "S. Kinger, D. Kinger, S. Thakkar, D. Bhake",
  ],
  [
    "2025",
    "Comparing BERT and Sentence-BERT for Automated Resume Screening",
    "A. Deshmukh, A. Raut Dahake",
  ],
];

function About() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Link to="/">
          <Logo />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft /> Back
          </Link>
        </Button>
      </header>
      <main className="mx-auto max-w-5xl space-y-16 px-5 pb-24 pt-8">
        <section>
          <div className="font-mono text-xs uppercase tracking-[0.25em] text-primary">
            Final year project · Department of Computer Science &amp; Engineering
          </div>
          <h1 className="mt-3 text-5xl font-extrabold leading-[0.95] md:text-6xl">
            AI-Based Smart Placement &amp; Recruitment Portal
          </h1>
          <p className="mt-6 max-w-3xl text-lg text-muted-foreground">
            One platform that connects students, companies and the college placement cell. It parses
            resumes with NLP, gives an explainable ATS score with tips, matches students to jobs
            with a match percentage and missing skills, ranks applicants for HR, and manages job
            fairs, drives and statistics.
          </p>
        </section>

        <section aria-labelledby="team">
          <h2 id="team" className="text-3xl font-bold">
            Team
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {team.map(([n, i], k) => (
              <div key={n} className="rounded-lg border border-border bg-card p-6 text-center">
                <div
                  className={`mx-auto grid size-16 place-items-center rounded-full font-display text-xl font-bold ${colors[k]}`}
                >
                  {i}
                </div>
                <div className="mt-4 font-semibold">{n}</div>
                <div className="text-xs text-muted-foreground">B.Tech CSE</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Guide: <span className="text-foreground">Benazir</span>
          </p>
        </section>

        <section aria-labelledby="problem">
          <h2 id="problem" className="text-3xl font-bold">
            The problem
          </h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2">
            {problems.map((p, i) => (
              <li key={p} className="flex gap-3 rounded-md border border-border p-4">
                <span className="font-mono text-primary">0{i + 1}</span>
                {p}
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="agents">
          <h2 id="agents" className="text-3xl font-bold">
            The AI agents
          </h2>
          <p className="mt-2 max-w-3xl text-muted-foreground">
            Five agents share one skill ontology and run as a pipeline in your browser. They use
            classical NLP (rules, TF-IDF, cosine similarity) — no language model is called and no
            resume leaves the device. A pluggable embedding interface marks where a
            sentence-transformer service will plug in.
          </p>
          <ol className="mt-6 space-y-3">
            {agents.map(([n, d], i) => (
              <li key={n} className="flex gap-4 rounded-lg border border-border bg-card p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary font-mono text-sm text-primary-foreground">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{n} Agent</h3>
                  <p className="text-sm text-muted-foreground">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="gap">
          <h2 id="gap" className="text-3xl font-bold">
            Research gap
          </h2>
          <div className="mt-6 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-secondary text-left text-xs">
                <tr>
                  <th className="p-3">Year</th>
                  <th>Title</th>
                  <th>Authors</th>
                </tr>
              </thead>
              <tbody>
                {lit.map(([y, t, a]) => (
                  <tr key={t} className="border-t border-border">
                    <td className="p-3 font-mono">{y}</td>
                    <td className="pr-3">{t}</td>
                    <td className="text-muted-foreground">{a}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">
            <strong>Gap:</strong> each study covers one step; none combines ATS scoring, matching,
            HR screening and placement management.
          </p>
        </section>

        <section aria-labelledby="scope">
          <h2 id="scope" className="text-3xl font-bold">
            Status and future scope
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-border p-5">
              <h3 className="font-semibold text-primary">Working today</h3>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>All four role workspaces and the full application flow</li>
                <li>PDF/DOCX/TXT parsing in the browser</li>
                <li>All five agents, explainable scores, skill-gap analysis</li>
                <li>ATS resume builder, aptitude tests, drives, reports, admin tools</li>
                <li>Account registration with hashed passwords (browser storage)</li>
              </ul>
            </div>
            <div className="rounded-lg border border-border p-5">
              <h3 className="font-semibold text-accent">Needs the backend</h3>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Node.js + Express API with MySQL and real authentication</li>
                <li>Sentence-transformer semantic matching</li>
                <li>Emailing resumes</li>
                <li>College-wide placement reports and interview calendar sync</li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
