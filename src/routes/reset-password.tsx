import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isApiMode } from "@/lib/data-mode";
import { api } from "@/lib/api-client";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ token: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Reset password — Helix" },
      { name: "description", content: "Set a new password for your Helix account." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    if (!token) {
      toast.error("Missing reset token.");
      return;
    }
    if (!isApiMode()) {
      toast.error("Password reset is only available when connected to the API.");
      return;
    }
    setBusy(true);
    try {
      await api.auth.resetPassword(token, password);
      toast.success("Password reset. You can sign in now.");
      navigate({ to: "/login" });
    } catch (ex) {
      toast.error((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout quote="A score you can't explain is a score you can't improve.">
      <h1 className="text-4xl font-bold">Reset password</h1>
      <p className="mt-2 text-muted-foreground">Choose a new password for your account.</p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <div className="space-y-2">
          <Label htmlFor="pw">New password</Label>
          <Input
            id="pw"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <Button type="submit" className="h-11 w-full" disabled={busy || !token}>
          {busy && <Loader2 className="animate-spin" />} Reset password
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          <Link to="/login" className="text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
