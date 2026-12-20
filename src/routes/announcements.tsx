import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useStore } from "@/lib/store";
import { Announce, AnnouncementList } from "@/components/announcements";

export const Route = createFileRoute("/announcements")({
  head: () => ({
    meta: [
      { title: "Announcements — Helix" },
      { name: "description", content: "Notices from the placement cell and platform admins." },
      { property: "og:title", content: "Announcements — Helix" },
      { property: "og:description", content: "Placement notices." },
    ],
  }),
  component: Announcements,
});

function Announcements() {
  const items = useStore((s) => s.announcements);
  const role = useStore((s) => s.role);
  const canPost = role === "placement" || role === "admin";
  return (
    <AppShell title="Announcements" subtitle="Notices from the placement cell and admins">
      <div className={canPost ? "grid gap-4 lg:grid-cols-[1fr_1.2fr]" : "max-w-3xl"}>
        {canPost && <Announce from={role === "admin" ? "Platform Admin" : "Placement Cell"} />}
        <AnnouncementList items={items} />
      </div>
    </AppShell>
  );
}
