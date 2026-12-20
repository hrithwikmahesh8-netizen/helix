import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { actions, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/student/events")({
  head: () => ({
    meta: [
      { title: "Drives & job fairs — Helix" },
      {
        name: "description",
        content: "Register for campus placement drives and job fairs you're eligible for.",
      },
      { property: "og:title", content: "Drives & job fairs — Helix" },
      { property: "og:description", content: "Campus drives and job fairs." },
    ],
  }),
  component: Events,
});

function Events() {
  const drives = useStore((s) => s.drives);
  const registered = useStore((s) => s.registeredDriveIds);
  const cgpa = useStore((s) => s.profile.cgpa);
  const [tab, setTab] = useState("upcoming");
  const today = new Date().toISOString().slice(0, 10);
  const list = useMemo(
    () =>
      drives
        .filter((d) =>
          tab === "upcoming"
            ? d.date >= today
            : tab === "mine"
              ? registered.includes(d.id)
              : d.date < today,
        )
        .sort((a, b) =>
          tab === "past" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
        ),
    [drives, tab, registered, today],
  );

  return (
    <AppShell
      allow={["student"]}
      title="Drives & fairs"
      subtitle="Register for on-campus hiring events."
    >
      <Tabs value={tab} onValueChange={setTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="mine">My registrations ({registered.length})</TabsTrigger>
          <TabsTrigger value="past">Past</TabsTrigger>
        </TabsList>
      </Tabs>
      {list.length === 0 ? (
        <Panel className="py-12 text-center text-muted-foreground">Nothing here yet.</Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((d) => {
            const isIn = registered.includes(d.id);
            const eligible = d.minCgpa == null || cgpa >= d.minCgpa;
            const full = d.registered >= d.capacity;
            const past = d.date < today;
            const fill = Math.round((d.registered / d.capacity) * 100);
            return (
              <Panel key={d.id} className="animate-rise">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="rounded-sm border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {d.kind}
                    </span>
                    <h3 className="mt-2 text-xl font-semibold">{d.title}</h3>
                    <div className="text-sm text-muted-foreground">{d.company}</div>
                  </div>
                  {isIn && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary">
                      REGISTERED
                    </span>
                  )}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{d.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CalendarDays className="size-3" />
                    {new Date(d.date).toLocaleDateString(undefined, { dateStyle: "medium" })}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3" />
                    {d.venue}
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="size-3" />
                    {d.registered}/{d.capacity}
                  </span>
                  {d.minCgpa != null && (
                    <span className={cn(!eligible && "text-destructive")}>
                      Min CGPA {d.minCgpa}
                    </span>
                  )}
                </div>
                <div className="mt-3 h-1.5 rounded-full bg-muted">
                  <div
                    className={cn("h-full rounded-full", fill > 90 ? "bg-accent" : "bg-primary")}
                    style={{ width: `${fill}%` }}
                  />
                </div>
                <div className="mt-4">
                  {past ? (
                    <span className="text-xs text-muted-foreground">
                      Event has ended · {d.attended} attended
                    </span>
                  ) : isIn ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        actions.unregisterDrive(d.id);
                        toast("Registration cancelled");
                      }}
                    >
                      Cancel registration
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!eligible || full}
                      onClick={() => {
                        actions.registerDrive(d.id);
                        toast.success("You're registered", {
                          description: `${d.title} · ${d.date}`,
                        });
                      }}
                    >
                      {full ? "Full" : eligible ? "Register" : `Needs CGPA ${d.minCgpa}`}
                    </Button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
