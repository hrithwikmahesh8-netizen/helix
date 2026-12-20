import { Link } from "@tanstack/react-router";
import { Logo, ScoreRing } from "./brand";

export function AuthLayout({ children, quote }: { children: React.ReactNode; quote: string }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="grain relative hidden overflow-hidden bg-paper p-12 text-paper-foreground lg:flex lg:flex-col">
        <div className="bg-dots absolute inset-0 opacity-60" />
        <Link to="/" className="relative">
          <Logo className="text-paper-foreground" />
        </Link>
        <div className="relative my-auto">
          <div className="mb-10 inline-block rounded-full bg-paper-foreground p-3">
            <ScoreRing value={88} size={120} label="match" />
          </div>
          <p className="max-w-md font-display text-4xl font-bold leading-tight">“{quote}”</p>
          <p className="mt-4 font-mono text-xs uppercase tracking-widest text-paper-muted">
            Helix design principle
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md animate-rise">
          <Link to="/" className="mb-10 inline-block lg:hidden">
            <Logo />
          </Link>
          {children}
        </div>
      </div>
    </div>
  );
}
