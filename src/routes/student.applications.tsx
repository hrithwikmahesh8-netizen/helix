import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CalendarClock, Inbox } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Monogram, Panel, StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { isApiMode } from "@/lib/data-mode";
import { actions, useMyApplications, useStore } from "@/lib/store";
import { toast } from "sonner";

export const Route = createFileRoute("/student/applications")({
  head: () => ({
    meta: [
      { title: "Application history — Helix" },
      { name: "description", content: "Every application you've sent and where it stands." },
      { property: "og:title", content: "Application history — Helix" },
      { property: "og:description", content: "Track your applications." },
    ],
  }),
  component: Applications,
});

function Applications() {
  const apps = useMyApplications();
  const jobs = useStore((s) => s.jobs);
  const apiMode = isApiMode();
  const [tab, setTab] = useState("all");
  const list = useMemo(
    () =>
      apps.filter(
        (a) =>
          tab === "all" ||
          (tab === "active"
            ? !["Rejected", "Offer"].includes(a.status)
            : tab === "closed"
              ? ["Rejected", "Offer"].includes(a.status)
              : a.status === tab),
      ),
    [apps, tab],
  );

  return (
    <AppShell
      allow={["student"]}
      title="Application history"
      subtitle={`${apps.length} application${apps.length === 1 ? "" : "s"} this season`}
    >
      <Tabs value={tab} onValueChange={setTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="Interview">Interviews</TabsTrigger>
          <TabsTrigger value="closed">Closed</TabsTrigger>
        </TabsList>
      </Tabs>
      {list.length === 0 ? (
        <Panel className="py-16 text-center">
          <Inbox className="mx-auto size-10 text-muted-foreground" />
          <p className="mt-4 font-medium">Nothing here yet</p>
          <Button asChild variant="link">
            <Link to="/student/jobs">Browse matching roles</Link>
          </Button>
        </Panel>
      ) : (
        <ol className="relative space-y-4 border-l border-border pl-6">
          {list.map((a) => {
            const j = jobs.find((x) => x.id === a.jobId);
            // Closed jobs leave the student job list. The API keeps the job title and company
            // on the application, so use those when the job is not in the list.
            const title = j?.title ?? a.jobTitle;
            const company = j?.company ?? a.jobCompany;
            const logo = j?.logo ?? (company ? company.slice(0, 2).toUpperCase() : "?");
            const closedJob = !j && Boolean(title);
            return (
              <li key={a.id} className="relative animate-rise">
                <span className="absolute -left-[31px] top-6 size-3 rounded-full border-2 border-background bg-primary" />
                <Panel className="flex flex-wrap items-center gap-4">
                  <Monogram text={logo} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{title ?? "Vacancy removed"}</span>
                      {closedJob && (
                        <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                          Vacancy closed
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {company} · applied{" "}
                      {new Date(a.appliedOn).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      })}
                    </div>
                    {a.note && (
                      <p className="mt-1 text-xs italic text-muted-foreground">“{a.note}”</p>
                    )}
                    {a.interviewAt && a.status === "Interview" && (
                      <p className="mt-2 flex items-center gap-1 text-xs text-accent">
                        <CalendarClock className="size-3.5" />
                        {new Date(a.interviewAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}{" "}
                        · {a.interviewMode ?? "online"}
                        {a.interviewLocation ? ` · ${a.interviewLocation}` : ""}
                      </p>
                    )}
                  </div>
                  <StatusPill status={a.status} />
                  {!apiMode && !["Rejected", "Offer"].includes(a.status) && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm">
                          Withdraw
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Withdraw this application?</AlertDialogTitle>
                          <AlertDialogDescription>
                            {j?.company} will no longer see you as an applicant. You can re-apply
                            later.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => {
                              actions.withdraw(a.id);
                              toast("Application withdrawn");
                            }}
                          >
                            Withdraw
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </Panel>
              </li>
            );
          })}
        </ol>
      )}
    </AppShell>
  );
}
