import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { actions, useMyNotifications } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Helix" },
      { name: "description", content: "Your Helix updates." },
      { property: "og:title", content: "Notifications — Helix" },
      { property: "og:description", content: "Your Helix updates." },
    ],
  }),
  component: Notifications,
});

function Notifications() {
  const list = useMyNotifications();
  return (
    <AppShell title="Notifications" subtitle="Matches, status changes and interviews">
      <div className="mb-4 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => actions.markAllRead(list.map((n) => n.id))}
        >
          Mark all read
        </Button>
      </div>
      {list.length === 0 ? (
        <Panel className="py-12 text-center text-muted-foreground">You're all caught up.</Panel>
      ) : (
        <div className="space-y-2">
          {list.map((n) => (
            <Panel
              key={n.id}
              className={cn("flex items-start gap-4", !n.read && "border-primary/40")}
            >
              <span
                className={cn(
                  "mt-2 size-2 shrink-0 rounded-full",
                  n.read ? "bg-muted" : "bg-accent",
                )}
              />
              <div className="flex-1">
                <div className={cn(!n.read && "font-semibold")}>{n.title}</div>
                <div className="text-sm text-muted-foreground">{n.body}</div>
              </div>
              {!n.read && (
                <Button variant="ghost" size="sm" onClick={() => actions.markRead(n.id)}>
                  Mark read
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => actions.removeNotification(n.id)}>
                Dismiss
              </Button>
            </Panel>
          ))}
        </div>
      )}
    </AppShell>
  );
}
