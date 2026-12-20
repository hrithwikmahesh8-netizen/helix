import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { RolePicker } from "@/components/role-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { makeAccount } from "@/lib/auth";
import { isApiMode } from "@/lib/data-mode";
import { actions, apiRegister } from "@/lib/store";
import type { Role } from "@/lib/types";
import { toast } from "sonner";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create account — Helix" },
      { name: "description", content: "Join Helix as a student, recruiter or placement cell." },
      { property: "og:title", content: "Create your Helix account" },
      {
        property: "og:description",
        content: "Start with transparent resume scoring and AI-assisted job matching.",
      },
    ],
  }),
  component: Register,
});

type Field = "name" | "email" | "pw" | "company" | "agree";

function Register() {
  const [role, setRole] = useState<Role>("student");
  const [form, setForm] = useState({ name: "", email: "", pw: "", company: "", industry: "" });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Partial<Record<Field, string>> = {};
    if (form.name.trim().length < 2) er.name = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = "Enter a valid email.";
    if (form.pw.length < 8) er.pw = "Use at least 8 characters.";
    if (role === "hr" && form.company.trim().length < 2) er.company = "Enter your company name.";
    if (!agree) er.agree = "Please accept the terms.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      if (isApiMode()) {
        const res = await apiRegister({
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.pw,
          role,
          ...(role === "hr"
            ? { company: { name: form.company.trim(), industry: form.industry.trim() } }
            : {}),
        });
        toast.success(res.message);
        navigate({ to: "/login" });
        return;
      }
      const account = await makeAccount(form.name, form.email, role, form.pw);
      const ok = actions.registerAccount(
        account,
        role === "hr"
          ? {
              company: {
                name: form.company.trim(),
                industry: form.industry.trim(),
                website: "",
                about: "",
                status: "Pending",
              },
            }
          : undefined,
      );
      if (!ok) {
        setErrors({ email: "An account with this email already exists. Try signing in." });
        return;
      }
      toast.success("Account created");
      navigate({ to: "/onboarding", search: { role, name: account.name } });
    } catch (ex) {
      toast.error((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = (
    k: "name" | "email" | "pw" | "company",
    label: string,
    type = "text",
    auto?: string,
  ) => (
    <div className="space-y-2">
      <Label htmlFor={k}>{label}</Label>
      <Input
        id={k}
        type={type}
        autoComplete={auto}
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        aria-invalid={!!errors[k]}
      />
      {errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>}
    </div>
  );

  return (
    <AuthLayout quote="Talent is evenly distributed. Opportunity should be too.">
      <h1 className="text-4xl font-bold">Create your account</h1>
      <p className="mt-2 text-muted-foreground">It takes about a minute.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <RolePicker value={role} onChange={setRole} roles={["student", "hr", "placement"]} />
        {field("name", "Full name", "text", "name")}
        {field("email", "Email", "email", "email")}
        {field("pw", "Password", "password", "new-password")}
        {role === "hr" && (
          <>
            {field("company", "Company name")}
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input
                id="industry"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              HR accounts must be approved by a platform admin before vacancies can be posted.
            </p>
          </>
        )}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} /> I agree to the terms
          and privacy policy
        </label>
        {errors.agree && <p className="text-xs text-destructive">{errors.agree}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Continue to onboarding
        </Button>
        <p className="text-xs text-muted-foreground">
          Accounts are stored in this browser only (passwords are salted and hashed) until the
          Express API is connected. Admin accounts are created by existing admins.
        </p>
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
