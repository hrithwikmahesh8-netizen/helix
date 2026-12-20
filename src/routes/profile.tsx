import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel, ScoreRing, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { POPULAR_SKILLS } from "@/lib/agents/ontology";
import { actions, profileCompleteness, roleLabel, useCompany, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Helix" },
      { name: "description", content: "Your Helix profile." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const role = useStore((s) => s.role);
  return (
    <AppShell
      title={role === "hr" ? "Company profile" : "Profile"}
      subtitle={role ? roleLabel[role] : ""}
    >
      {role === "student" ? <StudentProfile /> : role === "hr" ? <CompanyForm /> : <StaffProfile />}
    </AppShell>
  );
}

function StudentProfile() {
  const p = useStore((s) => s.profile);
  const upd = actions.updateProfile;
  const [custom, setCustom] = useState("");
  const pct = profileCompleteness(p);
  const field = (
    k:
      | "name"
      | "email"
      | "phone"
      | "location"
      | "college"
      | "branch"
      | "degree"
      | "linkedin"
      | "github"
      | "headline",
    label: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${k}`}>{label}</Label>
      <Input id={`p-${k}`} value={p[k]} onChange={(e) => upd({ [k]: e.target.value })} />
    </div>
  );
  const toggle = (s: string) =>
    actions.setSkills(p.skills.includes(s) ? p.skills.filter((x) => x !== s) : [...p.skills, s]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <Panel>
          <SectionTitle eyebrow="Basics" title="Personal details" />
          <div className="grid gap-3 sm:grid-cols-2">
            {field("name", "Full name")}
            {field("email", "Email")}
            {field("phone", "Phone")}
            {field("location", "Location")}
            {field("linkedin", "LinkedIn")}
            {field("github", "GitHub")}
          </div>
          <div className="mt-3">{field("headline", "Headline")}</div>
        </Panel>
        <Panel>
          <SectionTitle eyebrow="Academics" title="Education" />
          <div className="grid gap-3 sm:grid-cols-2">
            {field("college", "College")}
            {field("branch", "Branch")}
            {field("degree", "Degree")}
            <div className="space-y-1.5">
              <Label htmlFor="p-year">Graduation year</Label>
              <Input
                id="p-year"
                inputMode="numeric"
                value={p.gradYear}
                onChange={(e) => upd({ gradYear: Number(e.target.value) || p.gradYear })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-cgpa">CGPA (0–10)</Label>
              <Input
                id="p-cgpa"
                inputMode="decimal"
                value={p.cgpa || ""}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v) && v >= 0 && v <= 10) upd({ cgpa: v });
                }}
              />
            </div>
          </div>
        </Panel>
        <Panel>
          <SectionTitle eyebrow="Skills" title="What you can do" />
          <div className="flex flex-wrap gap-2">
            {[...new Set([...p.skills, ...POPULAR_SKILLS])].map((s) => {
              const on = p.skills.includes(s);
              return (
                <button
                  key={s}
                  aria-pressed={on}
                  onClick={() => toggle(s)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm transition-colors",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-foreground/40",
                  )}
                >
                  {s}
                </button>
              );
            })}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = custom.trim();
              if (v && !p.skills.includes(v)) actions.setSkills([...p.skills, v]);
              setCustom("");
            }}
          >
            <Input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Add another skill"
              aria-label="Add skill"
            />
            <Button type="submit" variant="outline">
              <Plus /> Add
            </Button>
          </form>
        </Panel>
        <Panel>
          <SectionTitle
            eyebrow="Work"
            title="Projects"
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
          {p.projects.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Projects are the strongest evidence for a fresher. Add at least one.
            </p>
          )}
          {p.projects.map((x, i) => (
            <div
              key={i}
              className="mb-3 grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_1fr_auto]"
            >
              <Input
                aria-label="Title"
                placeholder="Title"
                value={x.title}
                onChange={(e) =>
                  upd({
                    projects: p.projects.map((y, n) =>
                      n === i ? { ...y, title: e.target.value } : y,
                    ),
                  })
                }
              />
              <Input
                aria-label="Link"
                placeholder="Link"
                value={x.link}
                onChange={(e) =>
                  upd({
                    projects: p.projects.map((y, n) =>
                      n === i ? { ...y, link: e.target.value } : y,
                    ),
                  })
                }
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove project"
                onClick={() => upd({ projects: p.projects.filter((_, n) => n !== i) })}
              >
                <Trash2 />
              </Button>
              <Textarea
                className="sm:col-span-3"
                rows={2}
                aria-label="Description"
                placeholder="Problem → approach → result"
                value={x.description}
                onChange={(e) =>
                  upd({
                    projects: p.projects.map((y, n) =>
                      n === i ? { ...y, description: e.target.value } : y,
                    ),
                  })
                }
              />
            </div>
          ))}
        </Panel>
      </div>
      <Panel className="self-start text-center lg:sticky lg:top-24">
        <ScoreRing value={pct} size={140} label="complete" />
        <p className="mt-4 text-sm text-muted-foreground">
          {pct === 100
            ? "Your profile is complete."
            : "Complete profiles get more accurate matches and eligibility checks."}
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          Changes save automatically in this browser.
        </p>
      </Panel>
    </div>
  );
}

function CompanyForm() {
  const c = useCompany();
  const upd = actions.updateCompany;
  return (
    <div className="max-w-2xl">
      <Panel className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionTitle eyebrow="Company" title={c.name || "Your company"} />
          <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[11px]">
            {c.status.toUpperCase()}
          </span>
        </div>
        {(
          [
            ["industry", "Industry"],
            ["website", "Website"],
          ] as const
        ).map(([k, l]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`c-${k}`}>{l}</Label>
            <Input id={`c-${k}`} value={c[k]} onChange={(e) => upd({ [k]: e.target.value })} />
          </div>
        ))}
        <div className="space-y-1.5">
          <Label htmlFor="c-about">About</Label>
          <Textarea
            id="c-about"
            rows={4}
            value={c.about}
            onChange={(e) => upd({ about: e.target.value })}
          />
        </div>
        <Button onClick={() => toast.success("Saved")}>Save</Button>
      </Panel>
    </div>
  );
}

function StaffProfile() {
  const p = useStore((s) => s.profile);
  return (
    <div className="max-w-xl">
      <Panel className="space-y-3">
        {(
          [
            ["name", "Full name"],
            ["email", "Email"],
            ["college", "Institution / organisation"],
          ] as const
        ).map(([k, l]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`s-${k}`}>{l}</Label>
            <Input
              id={`s-${k}`}
              value={p[k]}
              onChange={(e) => actions.updateProfile({ [k]: e.target.value })}
            />
          </div>
        ))}
        <p className="text-xs text-muted-foreground">Changes save automatically in this browser.</p>
      </Panel>
    </div>
  );
}
