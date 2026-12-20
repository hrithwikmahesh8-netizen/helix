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
import { CalendarDays, Copy, Download, MapPin, Plus } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Announce, AnnouncementList } from "@/components/announcements";
import { downloadCsv } from "@/lib/api";
import { actions, useStore } from "@/lib/store";
import type { Drive } from "@/lib/types";
import { toast } from "sonner";

export const Route = createFileRoute("/placement")({
  head: () => ({
    meta: [
      { title: "Placement desk — Helix" },
      {
        name: "description",
        content:
          "Organise drives and job fairs, track registrations and attendance, publish announcements and export placement reports.",
      },
      { property: "og:title", content: "Placement desk — Helix" },
      { property: "og:description", content: "Placement cell workspace." },
    ],
  }),
  component: Placement,
});

const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 };
const axis = { fill: "var(--muted-foreground)", fontSize: 11 };

function Placement() {
  const drives = useStore((s) => s.drives);
  const candidates = useStore((s) => s.candidates);
  const announcements = useStore((s) => s.announcements);
  const [tab, setTab] = useState("events");
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = drives.filter((d) => d.date >= today);
  const past = drives.filter((d) => d.date < today);
  const attendance = past.reduce((a, d) => a + d.attended, 0);
  const pastReg = past.reduce((a, d) => a + d.registered, 0);
  const offers = candidates.filter((c) => c.status === "Offer").length;
  const chart = useMemo(
    () =>
      drives.map((d) => ({
        name: d.title.length > 16 ? `${d.title.slice(0, 15)}…` : d.title,
        Registered: d.registered,
        Attended: d.attended,
        Capacity: d.capacity,
      })),
    [drives],
  );

  const share = async (d: Drive) => {
    const text = `${d.kind}: ${d.title}\n${d.company} · ${new Date(d.date).toLocaleDateString(undefined, { dateStyle: "long" })} · ${d.venue}\n${d.minCgpa != null ? `Min CGPA ${d.minCgpa}\n` : ""}${d.description}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Event details copied — paste into WhatsApp, email or your notice board");
    } catch {
      toast.error("Couldn't access the clipboard.");
    }
  };
  const exportReport = () =>
    downloadCsv("placement_report.csv", [
      [
        "Event",
        "Type",
        "Company",
        "Date",
        "Venue",
        "Capacity",
        "Registered",
        "Attended",
        "Attendance %",
      ],
      ...drives.map((d) => [
        d.title,
        d.kind,
        d.company,
        d.date,
        d.venue,
        String(d.capacity),
        String(d.registered),
        String(d.attended),
        d.date < today && d.registered ? String(Math.round((d.attended / d.registered) * 100)) : "",
      ]),
    ]);

  return (
    <AppShell
      allow={["placement"]}
      title="Placement desk"
      subtitle="Drives, job fairs, registrations and reports"
    >
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ["Upcoming events", upcoming.length],
          ["Registrations (upcoming)", upcoming.reduce((a, d) => a + d.registered, 0)],
          ["Attendance (past)", pastReg ? `${Math.round((attendance / pastReg) * 100)}%` : "—"],
          ["Offers on platform", offers],
        ].map(([l, v]) => (
          <Panel key={l as string}>
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="font-display text-4xl font-bold">{v}</div>
          </Panel>
        ))}
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="events">Drives & fairs</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="news">Announcements</TabsTrigger>
        </TabsList>

        <TabsContent value="events" className="mt-4">
          <div className="mb-3 flex justify-end">
            <Button onClick={() => setOpen(true)}>
              <Plus /> New drive / fair
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {[...drives]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((d) => {
                const isPast = d.date < today;
                return (
                  <Panel key={d.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="rounded-sm border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                          {d.kind}
                          {isPast ? " · past" : ""}
                        </span>
                        <h3 className="mt-2 text-lg font-semibold">{d.title}</h3>
                        <div className="text-sm text-muted-foreground">{d.company}</div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Copy details of ${d.title}`}
                        onClick={() => share(d)}
                      >
                        <Copy /> Share
                      </Button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="size-3" />
                        {new Date(d.date).toLocaleDateString(undefined, { dateStyle: "medium" })}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="size-3" />
                        {d.venue}
                      </span>
                      {d.minCgpa != null && <span>Min CGPA {d.minCgpa}</span>}
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-md bg-secondary p-2">
                        <div className="font-display text-xl font-bold">{d.registered}</div>
                        registered
                      </div>
                      <div className="rounded-md bg-secondary p-2">
                        <div className="font-display text-xl font-bold">{d.capacity}</div>capacity
                      </div>
                      <div className="rounded-md bg-secondary p-2">
                        <label htmlFor={`att-${d.id}`} className="block text-xs">
                          attended
                        </label>
                        <div className="font-display text-xl font-bold">{d.attended}</div>
                      </div>
                    </div>
                    {d.registrations && d.registrations.length > 0 && (
                      <div className="mt-3 space-y-1.5 rounded-md border border-border p-2">
                        <div className="text-xs font-medium text-muted-foreground">
                          Registered students
                        </div>
                        {d.registrations.map((r) => (
                          <label
                            key={r.studentId}
                            className="flex items-center justify-between gap-2 text-sm"
                          >
                            <span>{r.name}</span>
                            <input
                              type="checkbox"
                              checked={!!r.attended}
                              disabled={!isPast && d.date !== today}
                              onChange={(e) =>
                                actions.markAttendance(d.id, r.studentId, e.target.checked)
                              }
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    {!isPast && d.date !== today && !d.registrations?.length && (
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Attendance can be marked on the day of the event.
                      </p>
                    )}
                  </Panel>
                );
              })}
          </div>
        </TabsContent>

        <TabsContent value="reports" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel>
            <SectionTitle
              eyebrow="Events"
              title="Registration vs attendance"
              action={
                <Button variant="outline" size="sm" onClick={exportReport}>
                  <Download /> CSV
                </Button>
              }
            />
            <div
              className="h-72"
              role="img"
              aria-label="Bar chart of registrations and attendance per event"
            >
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tip} />
                  <Legend />
                  <Bar dataKey="Registered" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Attended" fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

        </TabsContent>

        <TabsContent value="news" className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <Announce from="Placement Cell" />
          <AnnouncementList items={announcements} />
        </TabsContent>
      </Tabs>
      <DriveDialog open={open} onOpenChange={setOpen} />
    </AppShell>
  );
}

function DriveDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const blank = {
    title: "",
    company: "",
    date: "",
    venue: "",
    kind: "Drive" as Drive["kind"],
    capacity: "200",
    minCgpa: "",
    description: "",
  };
  const [f, setF] = useState(blank);
  const set =
    (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });
  const submit = () => {
    if (f.title.trim().length < 3 || f.company.trim().length < 2 || !f.venue.trim()) {
      toast.error("Title, company and venue are required.");
      return;
    }
    if (!f.date || f.date < new Date().toISOString().slice(0, 10)) {
      toast.error("Pick today or a future date.");
      return;
    }
    actions.addDrive({
      title: f.title.trim(),
      company: f.company.trim(),
      date: f.date,
      venue: f.venue.trim(),
      kind: f.kind,
      capacity: Math.max(1, Number(f.capacity) || 100),
      minCgpa: f.minCgpa ? Number(f.minCgpa) : null,
      description: f.description.trim() || "Details to follow.",
    });
    toast.success(`${f.kind} created and announced to students`);
    setF(blank);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New drive or job fair</DialogTitle>
          <DialogDescription>
            Students are notified and can register straight away.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dr-t">Title</Label>
            <Input id="dr-t" value={f.title} onChange={set("title")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-c">Company</Label>
            <Input id="dr-c" value={f.company} onChange={set("company")} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={f.kind} onValueChange={(v) => setF({ ...f, kind: v as Drive["kind"] })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Drive">Drive</SelectItem>
                <SelectItem value="Job Fair">Job Fair</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-d">Date</Label>
            <Input id="dr-d" type="date" value={f.date} onChange={set("date")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-v">Venue</Label>
            <Input id="dr-v" value={f.venue} onChange={set("venue")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-cap">Capacity</Label>
            <Input id="dr-cap" inputMode="numeric" value={f.capacity} onChange={set("capacity")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-cg">Min CGPA</Label>
            <Input id="dr-cg" inputMode="decimal" value={f.minCgpa} onChange={set("minCgpa")} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dr-de">Description</Label>
            <Textarea id="dr-de" rows={3} value={f.description} onChange={set("description")} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
