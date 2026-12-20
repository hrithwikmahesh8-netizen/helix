import { useState } from "react";
import { Panel, SectionTitle } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { actions } from "@/lib/store";
import { toast } from "sonner";

export function Announce({ from }: { from: string }) {
  const [t, setT] = useState("");
  const [b, setB] = useState("");
  return (
    <Panel className="self-start">
      <SectionTitle eyebrow="Broadcast" title="New announcement" />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (t.trim().length < 3 || b.trim().length < 5) {
            toast.error("Add a title and a message.");
            return;
          }
          actions.addAnnouncement(t.trim(), b.trim(), from);
          setT("");
          setB("");
          toast.success("Announcement published to students");
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="an-t">Title</Label>
          <Input id="an-t" value={t} onChange={(e) => setT(e.target.value)} maxLength={90} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="an-b">Message</Label>
          <Textarea
            id="an-b"
            rows={4}
            value={b}
            onChange={(e) => setB(e.target.value)}
            maxLength={500}
          />
        </div>
        <Button type="submit">Publish</Button>
      </form>
    </Panel>
  );
}

export function AnnouncementList({
  items,
}: {
  items: { id: string; title: string; body: string; from: string; at: string }[];
}) {
  if (items.length === 0)
    return <Panel className="py-12 text-center text-muted-foreground">No announcements yet.</Panel>;
  return (
    <ol className="space-y-3">
      {items.map((a) => (
        <li key={a.id}>
          <Panel>
            <div className="flex justify-between gap-3">
              <h3 className="font-semibold">{a.title}</h3>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {new Date(a.at).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
            <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-primary">
              {a.from}
            </p>
          </Panel>
        </li>
      ))}
    </ol>
  );
}
