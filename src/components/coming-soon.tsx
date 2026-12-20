import { AppShell } from "./app-shell";
import { DemoNote, Panel } from "./brand";

export function ComingSoon({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: string[];
}) {
  return (
    <AppShell title={title} subtitle={subtitle}>
      <Panel className="grain relative overflow-hidden">
        <div className="font-mono text-xs uppercase tracking-widest text-primary">
          Next build phase
        </div>
        <h2 className="mt-2 text-3xl font-bold">This workspace is being designed.</h2>
        <ul className="mt-6 grid gap-2 sm:grid-cols-2">
          {items.map((i) => (
            <li
              key={i}
              className="rounded-md border border-border p-3 text-sm text-muted-foreground"
            >
              {i}
            </li>
          ))}
        </ul>
      </Panel>
      <div className="mt-4">
        <DemoNote>Placeholder page — the full interactive version is not built yet.</DemoNote>
      </div>
    </AppShell>
  );
}
