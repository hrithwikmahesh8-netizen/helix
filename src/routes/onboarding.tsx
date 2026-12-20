import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { actions, roleHome, roleLabel, useStore } from "@/lib/store";
import { POPULAR_SKILLS } from "@/lib/agents/ontology";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const roles: Role[] = ["student", "hr", "placement", "admin"];

export const Route = createFileRoute("/onboarding")({
  validateSearch: (s: Record<string, unknown>) => ({
    role: (roles.includes(s["role"] as Role) ? s["role"] : "student") as Role,
    name: typeof s["name"] === "string" ? s["name"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Set up your workspace — Helix" },
      { name: "robots", content: "noindex" },
      { name: "description", content: "Role-specific onboarding for Helix." },
    ],
  }),
  component: Onboarding,
});

const stepTitles: Record<Role, string[]> = {
  student: ["Your studies", "Your skills", "Preferences"],
  hr: ["Your company"],
  placement: ["Your institution"],
  admin: ["Platform setup"],
};

function Onboarding() {
  const { role: wanted, name } = Route.useSearch();
  const hydrated = useStore((s) => s.hydrated);
  const session = useStore((s) => s.role);
  const profile = useStore((s) => s.profile);
  const company = useStore((s) => s.company);
  const navigate = useNavigate();
  const role = session ?? wanted;
  const flow = stepTitles[role];
  const [i, setI] = useState(0);
  const [f, setF] = useState({
    college: "",
    branch: "",
    gradYear: String(new Date().getFullYear() + 1),
    cgpa: "",
    location: "",
    industry: company.industry,
    website: company.website,
    about: company.about,
    institution: "",
  });
  const [skills, setSkills] = useState<string[]>([]);
  const last = i === flow.length - 1;

  useEffect(() => {
    if (hydrated && !session) navigate({ to: "/register" });
  }, [hydrated, session, navigate]);
  if (!hydrated || !session) return null;

  const set =
    (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });
  const input = (
    k: keyof typeof f,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="space-y-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} value={f[k]} onChange={set(k)} {...props} />
    </div>
  );

  const finish = () => {
    if (role === "student") {
      const cgpa = Number(f.cgpa);
      actions.updateProfile({
        ...(f.college ? { college: f.college } : {}),
        ...(f.branch ? { branch: f.branch } : {}),
        ...(f.location ? { location: f.location } : {}),
        ...(Number(f.gradYear) > 2000 ? { gradYear: Number(f.gradYear) } : {}),
        ...(cgpa > 0 && cgpa <= 10 ? { cgpa } : {}),
      });
      actions.setSkills(skills);
    } else if (role === "hr") {
      actions.updateCompany({ industry: f.industry, website: f.website, about: f.about });
    } else if (role === "placement") {
      actions.updateProfile({ college: f.institution });
    }
    toast.success(`Welcome to Helix${name ? `, ${name.split(" ")[0]}` : ""}!`);
    navigate({ to: roleHome[role] });
  };

  const title = flow[i]!;
  return (
    <AuthLayout quote="Start where you are. Use what you have.">
      <div className="font-mono text-xs uppercase tracking-widest text-primary">
        {roleLabel[role]} onboarding
      </div>
      <div className="mt-4 flex gap-2" aria-hidden>
        {flow.map((_, k) => (
          <div
            key={k}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              k <= i ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </div>
      <h1 key={i} className="mt-6 animate-rise text-4xl font-bold">
        {title}
      </h1>
      <form
        key={`f${i}`}
        className="mt-8 animate-rise space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (last) finish();
          else setI(i + 1);
        }}
      >
        {role === "student" && i === 0 && (
          <>
            {input("college", "College")}
            {input("branch", "Branch")}
            <div className="grid grid-cols-2 gap-3">
              {input("gradYear", "Graduation year", { inputMode: "numeric" })}
              {input("cgpa", "CGPA", { inputMode: "decimal", placeholder: "e.g. 8.2" })}
            </div>
          </>
        )}
        {role === "student" && i === 1 && (
          <div>
            <p className="mb-3 text-sm text-muted-foreground">
              Pick what you can defend in an interview. You can also import skills from a resume
              later.
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR_SKILLS.map((s) => {
                const on = skills.includes(s);
                return (
                  <button
                    type="button"
                    key={s}
                    aria-pressed={on}
                    onClick={() => setSkills(on ? skills.filter((x) => x !== s) : [...skills, s])}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-foreground/40",
                    )}
                  >
                    {on && <Check className="size-3" />}
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {role === "student" && i === 2 && (
          <>
            {input("location", "Preferred city")}
            <p className="text-xs text-muted-foreground">
              Signed in as {profile.name} · {profile.email}
            </p>
          </>
        )}
        {role === "hr" && (
          <>
            {input("industry", "Industry")}
            {input("website", "Website", { placeholder: "https://" })}
            <div className="space-y-2">
              <Label htmlFor="about">About the company</Label>
              <Textarea id="about" rows={3} value={f.about} onChange={set("about")} />
            </div>
            <p className="text-xs text-muted-foreground">
              {company.name} is pending admin approval. You can explore the hiring desk meanwhile.
            </p>
          </>
        )}
        {role === "placement" && input("institution", "Institution")}
        {role === "admin" && (
          <p className="text-muted-foreground">
            Nothing to configure yet — you can manage users and approvals from the control room.
          </p>
        )}
        <div className="flex gap-2 pt-4">
          {i > 0 && (
            <Button type="button" variant="outline" onClick={() => setI(i - 1)}>
              Back
            </Button>
          )}
          <Button type="submit" className="flex-1">
            {last ? "Enter workspace" : "Next"}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
