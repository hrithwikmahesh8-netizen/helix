import { useEffect, useState } from "react";
import {
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Loader2,
  ScanSearch,
  Sparkles,
  Target,
  Wand2,
} from "lucide-react";
import type { AgentRun } from "@/lib/agents/orchestrator";
import { cn } from "@/lib/utils";

const icons: Record<string, typeof Cpu> = {
  parsing: ScanSearch,
  skills: Wand2,
  ats: Target,
  matching: BrainCircuit,
  gaps: Sparkles,
  ranking: Sparkles,
};

/** Visual trace of the agent pipeline. Reveal is staggered for readability; `ms` is the real compute time. */
export function AgentPipeline({ runs, animate = true }: { runs: AgentRun[]; animate?: boolean }) {
  const [shown, setShown] = useState(animate ? 0 : runs.length);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!animate) {
      setShown(runs.length);
      return;
    }
    setShown(0);
    const timers = runs.map((_, i) => setTimeout(() => setShown(i + 1), 280 * (i + 1)));
    return () => timers.forEach(clearTimeout);
  }, [runs, animate]);

  return (
    <ol className="space-y-2" aria-label="AI agent pipeline">
      {runs.map((r, i) => {
        const Icon = icons[r.id] ?? Cpu;
        const done = i < shown;
        const expanded = open === r.id;
        return (
          <li
            key={r.id}
            className={cn(
              "rounded-md border transition-colors",
              done ? "border-primary/30 bg-primary/5" : "border-border",
            )}
          >
            <button
              type="button"
              disabled={!done}
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : r.id)}
              className="flex w-full items-center gap-3 p-3 text-left"
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-md",
                  done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {done ? <Icon className="size-4" /> : <Loader2 className="size-4 animate-spin" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{r.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {done ? r.summary : "Waiting…"}
                </span>
              </span>
              {done && (
                <>
                  <CheckCircle2 className="size-4 text-primary" />
                  <span className="font-mono text-[11px] text-muted-foreground">{r.ms} ms</span>
                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform",
                      expanded && "rotate-180",
                    )}
                  />
                </>
              )}
            </button>
            {done && expanded && (
              <ul className="space-y-1 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                {r.lines.map((l, k) => (
                  <li key={k} className="flex gap-2">
                    <span className="text-primary">›</span>
                    {l}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
