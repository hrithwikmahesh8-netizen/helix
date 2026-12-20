import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Building2, CalendarCheck, GraduationCap, Loader2, Shield } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyPassword } from "@/lib/auth";
import { isApiMode } from "@/lib/data-mode";
import { actions, apiSignIn, getState, roleHome, roleLabel } from "@/lib/store";
import type { Role } from "@/lib/types";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Helix" },
      {
        name: "description",
        content:
          "Sign in to your Helix workspace as a student, recruiter, placement officer or admin.",
      },
      { property: "og:title", content: "Sign in — Helix" },
      { property: "og:description", content: "Access your Helix placement workspace." },
    ],
  }),
  component: Login,
});

const demoRoles: { id: Role; icon: typeof Shield; blurb: string }[] = [
  { id: "student", icon: GraduationCap, blurb: "Resume lab, matches, tests" },
  { id: "hr", icon: Building2, blurb: "Ranked applicants, interviews" },
  { id: "placement", icon: CalendarCheck, blurb: "Drives, fairs, reports" },
  { id: "admin", icon: Shield, blurb: "Users, approvals, analytics" },
];

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setErr("Enter a valid email address.");
      return;
    }
    if (pw.length < 8) {
      setErr("Password must be at least 8 characters.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      if (isApiMode()) {
        const role = await apiSignIn(email.trim(), pw);
        toast.success("Welcome back");
        navigate({ to: roleHome[role] });
        return;
      }
      const account = getState().accounts.find((a) => a.email === email.trim().toLowerCase());
      if (!account || !(await verifyPassword(account, pw))) {
        setErr(
          "Email or password is incorrect. Accounts live in this browser — register first, or try a demo workspace below.",
        );
        return;
      }
      actions.signInAccount(account);
      toast.success(`Welcome back, ${account.name.split(" ")[0]}`);
      navigate({ to: roleHome[account.role] });
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout quote="A score you can't explain is a score you can't improve.">
      <h1 className="text-4xl font-bold">Welcome back</h1>
      <p className="mt-2 text-muted-foreground">Sign in to your workspace.</p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@college.edu"
            aria-invalid={!!err}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw">Password</Label>
          <Input
            id="pw"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="••••••••"
            aria-invalid={!!err}
          />
        </div>
        {err && (
          <p role="alert" className="text-sm text-destructive">
            {err}
          </p>
        )}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Sign in
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          <Link to="/forgot-password" className="text-primary hover:underline">
            Forgot password?
          </Link>
          {" · "}
          New here?{" "}
          <Link to="/register" className="text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </form>

      {!isApiMode() && (
        <div className="mt-8 border-t border-border pt-6">
          <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Or explore with sample data
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {demoRoles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  actions.signInDemo(r.id);
                  navigate({ to: roleHome[r.id] });
                }}
                className="flex items-start gap-2 rounded-md border border-border p-3 text-left transition-colors hover:border-primary"
              >
                <r.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-medium">{roleLabel[r.id]}</span>
                  <span className="block text-xs text-muted-foreground">{r.blurb}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Demo workspaces use fictional records and need no password.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
