import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ClipboardCheck, Clock, XCircle } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Panel, ScoreRing } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { shuffled } from "@/lib/aptitude";
import { actions, useStore } from "@/lib/store";
import type { AptitudeTest } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/student/tests")({
  head: () => ({
    meta: [
      { title: "Aptitude tests — Helix" },
      { name: "description", content: "Take timed aptitude tests created by recruiters." },
      { property: "og:title", content: "Aptitude tests — Helix" },
      { property: "og:description", content: "Timed screening tests." },
    ],
  }),
  component: Tests,
});

function Tests() {
  const tests = useStore((s) => s.tests);
  const attempts = useStore((s) => s.attempts);
  const key = useStore((s) => s.accountKey) ?? "demo:student";
  const jobs = useStore((s) => s.jobs);
  const [active, setActive] = useState<AptitudeTest | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const mine = (id: string) => attempts.find((a) => a.testId === id && a.studentKey === key);

  if (active) return <Taking test={active} onExit={() => setActive(null)} />;
  const review = reviewId ? tests.find((t) => t.id === reviewId) : null;

  return (
    <AppShell
      allow={["student"]}
      title="Aptitude tests"
      subtitle="Timed screening tests from recruiters. One attempt each."
    >
      {review && (
        <Panel className="mb-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">{review.title}</div>
              <div className="text-sm text-muted-foreground">
                Result: {mine(review.id)?.correct}/{mine(review.id)?.total} correct (
                {mine(review.id)?.percent}%)
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setReviewId(null)}>
              Close
            </Button>
          </div>
        </Panel>
      )}
      {tests.length === 0 ? (
        <Panel className="py-12 text-center text-muted-foreground">
          No tests have been published yet.
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tests.map((t) => {
            const a = mine(t.id);
            const job = jobs.find((j) => j.id === t.jobId);
            return (
              <Panel key={t.id} className="animate-rise">
                <div className="flex items-start gap-3">
                  <ClipboardCheck className="mt-1 size-5 text-primary" />
                  <div className="flex-1">
                    <h3 className="font-semibold">{t.title}</h3>
                    <p className="text-sm text-muted-foreground">
                      {t.company}
                      {job ? ` · for ${job.title}` : ""}
                    </p>
                  </div>
                  {!t.open && (
                    <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      CLOSED
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {t.durationMin} min
                  </span>
                  <span>{t.questions.length} questions</span>
                  <span>{[...new Set(t.questions.map((q) => q.category))].join(" · ")}</span>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  {a ? (
                    <>
                      <span className="font-display text-3xl font-bold text-primary">
                        {a.percent}%
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {a.correct}/{a.total} · taken {a.takenOn}
                      </span>
                    </>
                  ) : (
                    <Button size="sm" disabled={!t.open} onClick={() => setActive(t)}>
                      {t.open ? "Start test" : "Closed"}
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

function Taking({ test, onExit }: { test: AptitudeTest; onExit: () => void }) {
  const seed = useRef(Math.floor(Math.random() * 1e9) + 1).current;
  const qs = useMemo(
    () =>
      shuffled(test.questions, seed).map((q) => ({
        ...q,
        options: shuffled(q.options, seed + q.id.length * 7),
      })),
    [test, seed],
  );
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [left, setLeft] = useState(test.durationMin * 60);
  const [done, setDone] = useState<null | { correct: number; total: number; percent: number }>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const finish = async (manual = false) => {
    if (done || submittingRef.current) return;
    if (!manual && autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const r = await actions.submitAttempt({
        testId: test.id,
        answers: answersRef.current,
        secondsUsed: test.durationMin * 60 - left,
      });
      if (r) setDone(r);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setLeft((n) => (n <= 0 ? 0 : n - 1)), 1000);
    return () => clearInterval(t);
  }, [done]);
  useEffect(() => {
    if (left <= 0 && !done) finish(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [left]);

  const q = qs[i]!;
  const mm = Math.max(0, Math.floor(left / 60));
  const ss = String(Math.max(0, left % 60)).padStart(2, "0");

  return (
    <AppShell
      allow={["student"]}
      title={test.title}
      subtitle={done ? "Result" : `Question ${i + 1} of ${qs.length}`}
    >
      {done ? (
        <div className="mx-auto max-w-2xl space-y-4">
          <Panel className="flex flex-col items-center gap-4 text-center">
            <ScoreRing value={done.percent} size={140} label="score" />
            <p className="text-lg">
              {done.correct} of {done.total} correct
            </p>
            <Button onClick={onExit}>Back to tests</Button>
          </Panel>
          {qs.map((x, n) => {
            const ok = answers[x.id] === x.answer;
            return (
              <Panel key={x.id}>
                <div className="flex gap-2 text-sm">
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                  )}
                  <div>
                    <div className="font-medium">
                      {n + 1}. {x.text}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Your answer: {answers[x.id] ?? "—"}
                      {!ok && x.answer && (
                        <>
                          {" "}
                          · Correct: <span className="text-primary">{x.answer}</span>
                        </>
                      )}
                    </div>
                    {x.explanation && (
                      <div className="mt-1 text-xs text-muted-foreground">{x.explanation}</div>
                    )}
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-center gap-4">
            <Progress value={((i + 1) / qs.length) * 100} className="flex-1" />
            <span
              role="timer"
              aria-label="Time left"
              className={cn("font-mono text-sm", left < 60 && "text-destructive")}
            >
              {mm}:{ss}
            </span>
          </div>
          <Panel>
            <div className="font-mono text-[11px] uppercase tracking-widest text-primary">
              {q.category}
            </div>
            <h2 className="mt-2 text-xl font-semibold">{q.text}</h2>
            <div role="radiogroup" aria-label="Options" className="mt-5 space-y-2">
              {q.options.map((o) => (
                <button
                  key={o}
                  role="radio"
                  aria-checked={answers[q.id] === o}
                  onClick={() => setAnswers({ ...answers, [q.id]: o })}
                  className={cn(
                    "w-full rounded-md border px-4 py-3 text-left text-sm transition-colors",
                    answers[q.id] === o
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-foreground/40",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          </Panel>
          <div className="flex justify-between">
            <Button variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}>
              Previous
            </Button>
            {i < qs.length - 1 ? (
              <Button onClick={() => setI(i + 1)}>Next</Button>
            ) : (
              <Button onClick={() => finish(true)} disabled={submitting}>
                {submitting
                  ? "Submitting…"
                  : `Submit (${Object.keys(answers).length}/${qs.length} answered)`}
              </Button>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
