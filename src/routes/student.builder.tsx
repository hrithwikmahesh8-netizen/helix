import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, Plus, Printer, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel, ScoreRing, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { runAtsAgent } from "@/lib/agents/ats-agent";
import { parseResume } from "@/lib/agents/parsing-agent";
import { buildResume } from "@/lib/resume-builder";
import { actions, useStore } from "@/lib/store";
import { toast } from "sonner";

export const Route = createFileRoute("/student/builder")({
  head: () => ({
    meta: [
      { title: "ATS resume builder — Helix" },
      {
        name: "description",
        content:
          "Build a clean, single-column, ATS-friendly resume from your profile and see its ATS score live.",
      },
      { property: "og:title", content: "ATS resume builder — Helix" },
      { property: "og:description", content: "Create an ATS-friendly resume." },
    ],
  }),
  component: Builder,
});

function Builder() {
  const p = useStore((s) => s.profile);
  const jobs = useStore((s) => s.jobs);
  const open = jobs.filter((j) => j.status === "open");
  const [target, setTarget] = useState(open[0]?.id ?? "");
  const [skill, setSkill] = useState("");
  const built = useMemo(() => buildResume(p), [p]);
  const job = open.find((j) => j.id === target);
  const report = useMemo(
    () =>
      runAtsAgent(
        built.text,
        parseResume(built.text),
        job ? [...job.skills, ...job.niceToHave] : [],
      ),
    [built, job],
  );

  const upd = actions.updateProfile;
  const txt = (
    k:
      | "name"
      | "email"
      | "phone"
      | "location"
      | "linkedin"
      | "github"
      | "college"
      | "branch"
      | "headline",
    label: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`b-${k}`}>{label}</Label>
      <Input id={`b-${k}`} value={p[k]} onChange={(e) => upd({ [k]: e.target.value })} />
    </div>
  );

  const download = () => {
    const url = URL.createObjectURL(new Blob([built.text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(p.name || "resume").replace(/\s+/g, "_")}_resume.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      allow={["student"]}
      title="ATS resume builder"
      subtitle="Single column, standard headings, plain bullets — what parsers read best."
    >
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-4 print:hidden">
          <Panel>
            <SectionTitle eyebrow="Details" title="About you" />
            <div className="grid gap-3 sm:grid-cols-2">
              {txt("name", "Full name")}
              {txt("email", "Email")}
              {txt("phone", "Phone")}
              {txt("location", "Location")}
              {txt("linkedin", "LinkedIn URL")}
              {txt("github", "GitHub URL")}
            </div>
            <div className="mt-3">{txt("headline", "Headline / summary")}</div>
          </Panel>
          <Panel>
            <SectionTitle eyebrow="Education" title="Your degree" />
            <div className="grid gap-3 sm:grid-cols-2">
              {txt("college", "College")}
              {txt("branch", "Branch")}
              <div className="space-y-1.5">
                <Label htmlFor="b-year">Graduation year</Label>
                <Input
                  id="b-year"
                  inputMode="numeric"
                  value={p.gradYear}
                  onChange={(e) => upd({ gradYear: Number(e.target.value) || p.gradYear })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b-cgpa">CGPA</Label>
                <Input
                  id="b-cgpa"
                  inputMode="decimal"
                  value={p.cgpa || ""}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v) && v <= 10) upd({ cgpa: v });
                  }}
                />
              </div>
            </div>
          </Panel>
          <Panel>
            <SectionTitle
              eyebrow="Experience"
              title="Internships & jobs"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    upd({
                      experience: [
                        ...p.experience,
                        { company: "", role: "", duration: "", description: "" },
                      ],
                    })
                  }
                >
                  <Plus /> Add
                </Button>
              }
            />
            {p.experience.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Add internships, part-time work or freelance projects.
              </p>
            )}
            {p.experience.map((e, i) => (
              <div
                key={i}
                className="mb-4 grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2"
              >
                {(["role", "company", "duration"] as const).map((k) => (
                  <Input
                    key={k}
                    aria-label={k}
                    placeholder={
                      k === "duration" ? "e.g. Summer 2026" : k[0]!.toUpperCase() + k.slice(1)
                    }
                    value={e[k]}
                    onChange={(ev) =>
                      upd({
                        experience: p.experience.map((x, n) =>
                          n === i ? { ...x, [k]: ev.target.value } : x,
                        ),
                      })
                    }
                  />
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Remove"
                  onClick={() => upd({ experience: p.experience.filter((_, n) => n !== i) })}
                >
                  <Trash2 />
                </Button>
                <Textarea
                  className="sm:col-span-2"
                  rows={2}
                  aria-label="What you did"
                  placeholder="Built X using Y, resulting in Z (add numbers)"
                  value={e.description}
                  onChange={(ev) =>
                    upd({
                      experience: p.experience.map((x, n) =>
                        n === i ? { ...x, description: ev.target.value } : x,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </Panel>
          <Panel>
            <SectionTitle
              eyebrow="Projects"
              title="What you've built"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    upd({ projects: [...p.projects, { title: "", description: "", link: "" }] })
                  }
                >
                  <Plus /> Add
                </Button>
              }
            />
            {p.projects.map((x, i) => (
              <div
                key={i}
                className="mb-4 grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2"
              >
                <Input
                  aria-label="Project title"
                  placeholder="Title"
                  value={x.title}
                  onChange={(ev) =>
                    upd({
                      projects: p.projects.map((y, n) =>
                        n === i ? { ...y, title: ev.target.value } : y,
                      ),
                    })
                  }
                />
                <Input
                  aria-label="Project link"
                  placeholder="Link (optional)"
                  value={x.link}
                  onChange={(ev) =>
                    upd({
                      projects: p.projects.map((y, n) =>
                        n === i ? { ...y, link: ev.target.value } : y,
                      ),
                    })
                  }
                />
                <Textarea
                  className="sm:col-span-2"
                  rows={2}
                  aria-label="Description"
                  placeholder="Problem → approach → result"
                  value={x.description}
                  onChange={(ev) =>
                    upd({
                      projects: p.projects.map((y, n) =>
                        n === i ? { ...y, description: ev.target.value } : y,
                      ),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => upd({ projects: p.projects.filter((_, n) => n !== i) })}
                >
                  <Trash2 /> Remove
                </Button>
              </div>
            ))}
          </Panel>
          <Panel>
            <SectionTitle eyebrow="Skills" title="Tools you can defend" />
            <div className="mb-3 flex flex-wrap gap-2">
              {p.skills.map((s) => (
                <button
                  key={s}
                  onClick={() => actions.setSkills(p.skills.filter((x) => x !== s))}
                  aria-label={`Remove ${s}`}
                  className="rounded-sm bg-primary/10 px-2 py-1 font-mono text-xs text-primary hover:bg-destructive/10 hover:text-destructive"
                >
                  {s} ×
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const v = skill.trim();
                if (v) actions.setSkills([...p.skills, v]);
                setSkill("");
              }}
            >
              <Input
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="Add a skill and press Enter"
                aria-label="Add skill"
              />
              <Button type="submit" variant="outline">
                Add
              </Button>
            </form>
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Panel className="print:hidden">
            <div className="flex flex-wrap items-center gap-4">
              <ScoreRing value={report.total} size={96} stroke={8} label="ATS" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">Live ATS score of this resume</div>
                <div className="text-xs text-muted-foreground">
                  {report.tips[0] ? `Top tip: ${report.tips[0].title}` : "No issues found"}
                </div>
              </div>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger className="w-48" aria-label="Target role">
                  <SelectValue placeholder="Target role" />
                </SelectTrigger>
                <SelectContent>
                  {open.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="mt-4 flex gap-2">
              <Button size="sm" onClick={() => window.print()}>
                <Printer /> Print / Save as PDF
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  download();
                  toast.success("Downloaded");
                }}
              >
                <Download /> .txt
              </Button>
            </div>
          </Panel>
          <article
            aria-label="Resume preview"
            className="rounded-lg bg-white p-8 font-sans text-[13px] leading-relaxed text-neutral-900 shadow-xl print:rounded-none print:p-0 print:shadow-none"
          >
            <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
              {p.name || "Your Name"}
            </h2>
            <p className="text-neutral-600">
              {[p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | ") ||
                "email | phone | location"}
            </p>
            {built.sections.map((s) => (
              <section key={s.title} className="mt-4">
                <h3 className="border-b border-neutral-300 pb-0.5 text-xs font-bold uppercase tracking-widest text-neutral-900">
                  {s.title}
                </h3>
                {s.lines.map((l, i) => (
                  <p key={i} className={l.startsWith("- ") ? "ml-4 list-item list-disc" : "mt-1"}>
                    {l.replace(/^- /, "")}
                  </p>
                ))}
              </section>
            ))}
          </article>
        </div>
      </div>
    </AppShell>
  );
}
