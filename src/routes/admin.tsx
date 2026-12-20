import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, Plus, Search, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { actions, roleLabel, useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Control room — Helix" },
      {
        name: "description",
        content:
          "Manage users and roles, approve companies, set permissions and monitor platform activity.",
      },
      { property: "og:title", content: "Control room — Helix" },
      { property: "og:description", content: "Admin workspace." },
    ],
  }),
  component: Admin,
});

const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 };
const axis = { fill: "var(--muted-foreground)", fontSize: 11 };
const roles: Role[] = ["student", "hr", "placement", "admin"];

function Admin() {
  const users = useStore((s) => s.users);
  const companies = useStore((s) => s.companies);
  const permissions = useStore((s) => s.permissions);
  const audit = useStore((s) => s.audit);
  const jobs = useStore((s) => s.jobs);
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const pending = companies.filter((c) => c.status === "Pending");
  const list = useMemo(
    () => users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())),
    [users, q],
  );
  const byRole = roles.map((r) => ({
    role: roleLabel[r],
    users: users.filter((u) => u.role === r).length,
  }));

  return (
    <AppShell
      allow={["admin"]}
      title="Control room"
      subtitle="Users, approvals, permissions and platform health"
    >
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ["Users", users.length],
          ["Active", users.filter((u) => u.active).length],
          ["Pending companies", pending.length],
          ["Open vacancies", jobs.filter((j) => j.status === "open").length],
        ].map(([l, v]) => (
          <Panel key={l as string}>
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="font-display text-4xl font-bold">{v}</div>
          </Panel>
        ))}
      </div>
      <Tabs defaultValue="users">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="companies">
            Company approvals{pending.length ? ` (${pending.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="perms">Permissions</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-4">
          <div className="mb-3 flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search users"
                aria-label="Search users"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <Button onClick={() => setAdd(true)}>
              <Plus /> Add user
            </Button>
          </div>
          <Panel className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3">Name</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th className="pr-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="border-t border-border">
                    <td className="p-3">
                      <div className="font-medium">{u.name}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td>
                      <Select
                        value={u.role}
                        onValueChange={(v) => {
                          actions.setUserRole(u.id, v as Role);
                          toast.success(`${u.name} is now ${roleLabel[v as Role]}`);
                        }}
                      >
                        <SelectTrigger className="h-8 w-40" aria-label={`Role for ${u.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {roles.map((r) => (
                            <SelectItem key={r} value={r}>
                              {roleLabel[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="text-muted-foreground">{u.joined}</td>
                    <td>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono text-[11px]",
                          u.active
                            ? "border-primary/50 text-primary"
                            : "border-destructive/50 text-destructive",
                        )}
                      >
                        {u.active ? "ACTIVE" : "SUSPENDED"}
                      </span>
                    </td>
                    <td className="pr-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          actions.toggleUser(u.id);
                        }}
                      >
                        {u.active ? "Suspend" : "Reactivate"}
                      </Button>
                    </td>
                  </tr>
                ))}
                {list.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted-foreground">
                      No users match “{q}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Panel>
          <p className="mt-2 text-xs text-muted-foreground">
            The last active admin can't be demoted or suspended.
          </p>
        </TabsContent>

        <TabsContent value="companies" className="mt-4 space-y-3">
          {companies.map((c) => (
            <Panel key={c.id} className="flex flex-wrap items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground">
                  {c.industry || "—"} · {c.contact}
                </div>
              </div>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 font-mono text-[11px]",
                  c.status === "Approved"
                    ? "border-primary/50 text-primary"
                    : c.status === "Rejected"
                      ? "border-destructive/50 text-destructive"
                      : "border-warn/50 text-warn",
                )}
              >
                {c.status.toUpperCase()}
              </span>
              {c.status !== "Approved" && (
                <Button
                  size="sm"
                  onClick={() => {
                    actions.setCompanyStatus(c.id, "Approved");
                    toast.success(`${c.name} approved`);
                  }}
                >
                  <Check /> Approve
                </Button>
              )}
              {c.status === "Pending" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    actions.setCompanyStatus(c.id, "Rejected");
                    toast(`${c.name} rejected`);
                  }}
                >
                  <X /> Reject
                </Button>
              )}
              {c.status === "Approved" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    actions.setCompanyStatus(c.id, "Rejected");
                    toast(`Access revoked for ${c.name}`);
                  }}
                >
                  Revoke
                </Button>
              )}
            </Panel>
          ))}
        </TabsContent>

        <TabsContent value="perms" className="mt-4">
          <Panel className="overflow-x-auto">
            <SectionTitle eyebrow="Role-based access" title="Permission matrix" />
            <div className="grid gap-4 md:grid-cols-2">
              {roles.map((r) => (
                <div key={r} className="rounded-md border border-border p-4">
                  <div className="mb-3 font-medium">{roleLabel[r]}</div>
                  {Object.entries(permissions[r]).map(([perm, on]) => (
                    <label key={perm} className="flex items-center justify-between py-1.5 text-sm">
                      {perm}
                      <Switch
                        checked={on}
                        onCheckedChange={() => {
                          actions.togglePermission(r, perm);
                          toast(`${roleLabel[r]}: ${perm} ${on ? "disabled" : "enabled"}`);
                        }}
                        aria-label={`${roleLabel[r]} ${perm}`}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Prototype: these flags are stored and audited but enforced server-side only once the
              Express API enforces RBAC.
            </p>
          </Panel>
        </TabsContent>

        <TabsContent value="analytics" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel>
            <SectionTitle eyebrow="Live" title="Users by role" />
            <div className="h-64" role="img" aria-label="Bar chart of users by role">
              <ResponsiveContainer>
                <BarChart data={byRole}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="role" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tip} />
                  <Bar dataKey="users" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          <Panel>
            {audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <ol className="divide-y divide-border">
                {audit.slice(0, 40).map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                    <span>
                      <span className="font-medium">{a.actor}</span>{" "}
                      <span className="text-muted-foreground">{a.action}</span>
                    </span>
                    <time className="font-mono text-xs text-muted-foreground" dateTime={a.at}>
                      {new Date(a.at).toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </TabsContent>
      </Tabs>
      <AddUser open={add} onOpenChange={setAdd} />
    </AppShell>
  );
}

function AddUser({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const users = useStore((s) => s.users);
  const [f, setF] = useState({ name: "", email: "", role: "student" as Role });
  const submit = () => {
    if (f.name.trim().length < 2) {
      toast.error("Enter a name.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(f.email)) {
      toast.error("Enter a valid email.");
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === f.email.toLowerCase())) {
      toast.error("That email already exists.");
      return;
    }
    actions.addUser(f.name.trim(), f.email.trim(), f.role);
    toast.success(`${roleLabel[f.role]} record created`);
    setF({ name: "", email: "", role: "student" });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>
            Creates a directory record. The person registers with the same email to get a login.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="au-n">Name</Label>
            <Input
              id="au-n"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="au-e">Email</Label>
            <Input
              id="au-e"
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={f.role} onValueChange={(v) => setF({ ...f, role: v as Role })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {roleLabel[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Add</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
