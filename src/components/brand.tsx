import { cn } from "@/lib/utils";
import type { ApplicationStatus } from "@/lib/types";

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <circle
          cx="16"
          cy="16"
          r="14"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeDasharray="60 28"
        />
        <circle
          cx="16"
          cy="16"
          r="7"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeDasharray="22 22"
        />
        <circle cx="16" cy="16" r="2.4" fill="var(--primary)" />
      </svg>
      helix<span className="text-primary">.</span>
    </span>
  );
}

export function ScoreRing({
  value,
  size = 140,
  stroke = 10,
  label,
  color = "var(--primary)",
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative inline-grid place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label ?? "Score"} ${value} of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
          style={{
            transition: "stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)",
            filter: `drop-shadow(0 0 8px color-mix(in oklab, ${color} 50%, transparent))`,
          }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-display font-bold leading-none" style={{ fontSize: size * 0.28 }}>
          {value}
        </div>
        {label && (
          <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {label}
          </div>
        )}
      </div>
    </div>
  );
}

const statusStyle: Record<ApplicationStatus, string> = {
  Applied: "border-border text-muted-foreground",
  Screening: "border-sky/50 text-sky",
  Shortlisted: "border-warn/50 text-warn",
  Interview: "border-accent/60 text-accent",
  Offer: "border-primary/60 bg-primary/10 text-primary",
  Rejected: "border-destructive/50 text-destructive",
};

export function StatusPill({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider",
        statusStyle[status],
      )}
    >
      {status}
    </span>
  );
}

export function MatchBadge({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-primary text-primary-foreground"
      : score >= 55
        ? "bg-warn text-ink"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-2 py-0.5 font-mono text-xs font-semibold",
        tone,
      )}
    >
      {score}% match
    </span>
  );
}

export function Monogram({ text, className }: { text: string; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-md border border-border bg-secondary font-display text-sm font-bold",
        className,
      )}
    >
      {text}
    </span>
  );
}

export function DemoNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-dashed border-warn/40 bg-warn/5 px-3 py-2 text-xs text-warn">
      <span className="font-mono font-semibold">DEMO</span>
      <span className="text-muted-foreground">{children}</span>
    </p>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
            {eyebrow}
          </div>
        )}
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-card p-5", className)}>
      {children}
    </section>
  );
}
