import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  FileSearch,
  FileText,
  Gauge,
  GraduationCap,
  History,
  Info,
  LogOut,
  Megaphone,
  Menu,
  RotateCcw,
  Shield,
  User,
  Users,
  X,
} from "lucide-react";
import { Logo } from "./brand";
import { isApiMode } from "@/lib/data-mode";
import { actions, resetDemo, roleHome, roleLabel, useMyNotifications, useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type To =
  | "/student"
  | "/student/resume"
  | "/student/builder"
  | "/student/jobs"
  | "/student/applications"
  | "/student/tests"
  | "/student/events"
  | "/hr"
  | "/placement"
  | "/admin"
  | "/profile"
  | "/notifications"
  | "/announcements"
  | "/about";
type Item = { to: To; label: string; icon: typeof Gauge };

const nav: Record<Role, Item[]> = {
  student: [
    { to: "/student", label: "Overview", icon: Gauge },
    { to: "/student/resume", label: "Resume lab", icon: FileSearch },
    { to: "/student/builder", label: "Resume builder", icon: FileText },
    { to: "/student/jobs", label: "Discover jobs", icon: Briefcase },
    { to: "/student/applications", label: "Applications", icon: History },
    { to: "/student/tests", label: "Aptitude tests", icon: ClipboardCheck },
    { to: "/student/events", label: "Drives & fairs", icon: CalendarDays },
  ],
  hr: [{ to: "/hr", label: "Hiring desk", icon: Users }],
  placement: [{ to: "/placement", label: "Placement desk", icon: CalendarDays }],
  admin: [{ to: "/admin", label: "Control room", icon: Shield }],
};

/** Redirects signed-out visitors to /login and wrong-role visitors to their own workspace. */
function useGuard(allow?: Role[]) {
  const hydrated = useStore((s) => s.hydrated);
  const role = useStore((s) => s.role);
  const navigate = useNavigate();
  const allowed = !!role && (!allow || allow.includes(role));
  useEffect(() => {
    if (!hydrated) return;
    if (!role) navigate({ to: "/login" });
    else if (!allowed) navigate({ to: roleHome[role] });
  }, [hydrated, role, allowed, navigate]);
  return { ready: hydrated && allowed, role };
}

export function AppShell({
  children,
  title,
  subtitle,
  allow,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  allow?: Role[];
}) {
  const { ready, role: current } = useGuard(allow);
  const demo = useStore((s) => s.demo);
  const notifications = useMyNotifications();
  const unread = notifications.filter((n) => !n.read).length;
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    const menu = menuRef.current;
    const menuButton = menuButtonRef.current;
    const focusables = () =>
      menu
        ? Array.from(
            menu.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          )
        : [];
    document.body.style.overflow = "hidden";
    focusables()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    desktop.addEventListener("change", onDesktop);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onDesktop);
      document.body.style.overflow = previousOverflow;
      const focusTarget =
        previousFocus && previousFocus !== document.body && document.contains(previousFocus)
          ? previousFocus
          : menuButton;
      focusTarget?.focus();
    };
  }, [open]);

  if (!ready || !current) {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-live="polite">
        <div className="w-72 space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <span className="sr-only">Loading your workspace…</span>
        </div>
      </div>
    );
  }
  const role = current;

  const items: Item[] = [
    ...nav[role],
    { to: "/announcements", label: "Announcements", icon: Megaphone },
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/profile", label: role === "hr" ? "Company profile" : "Profile", icon: User },
    { to: "/about", label: "About the project", icon: Info },
  ];

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 overflow-y-auto p-4" aria-label="Main">
      <Link to="/" className="mb-6 px-2">
        <Logo />
      </Link>
      <div className="mb-2 px-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {roleLabel[role]} workspace
      </div>
      {items.map((i) => {
        const active = path === i.to;
        return (
          <Link
            key={i.to}
            to={i.to}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-sidebar-accent text-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
            )}
          >
            {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded bg-primary" />}
            <i.icon className={cn("size-4", active && "text-primary")} />
            {i.label}
            {i.to === "/notifications" && unread > 0 && (
              <span className="ml-auto rounded-full bg-accent px-1.5 font-mono text-[10px] text-accent-foreground">
                {unread}
              </span>
            )}
          </Link>
        );
      })}
      <div className="mt-auto rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
        {isApiMode() ? (
          <>
            Connected to the <span className="text-primary">Helix API</span>.
          </>
        ) : (
          <>
            {demo ? (
              <>
                Exploring with <span className="text-warn">fictional demo data</span>.
              </>
            ) : (
              <>
                Your data is stored <span className="text-warn">in this browser only</span>.
              </>
            )}{" "}
            Backend not connected.
          </>
        )}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen w-64 print:!hidden shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        {sidebar}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-ink/70 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside
            ref={menuRef}
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Main menu"
            tabIndex={-1}
            className="absolute inset-y-0 left-0 w-72 max-w-[calc(100vw-2rem)] animate-in slide-in-from-left border-r border-sidebar-border bg-sidebar"
          >
            <button
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-4 p-2"
            >
              <X className="size-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center gap-3 print:hidden border-b border-border bg-background/80 px-4 py-3 backdrop-blur-md md:px-8">
          <button
            ref={menuButtonRef}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            className="rounded-md p-2 hover:bg-muted lg:hidden"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold md:text-2xl">{title}</h1>
            {subtitle && (
              <p className="hidden truncate text-sm text-muted-foreground md:block">{subtitle}</p>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                className="relative rounded-md p-2 hover:bg-muted"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
              >
                <Bell className="size-5" />
                {unread > 0 && (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-accent" />
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {notifications.length === 0 && (
                  <div className="px-2 py-3 text-sm text-muted-foreground">
                    You're all caught up.
                  </div>
                )}
                {notifications.slice(0, 4).map((n) => (
                  <DropdownMenuItem
                    key={n.id}
                    onClick={() => actions.markRead(n.id)}
                    className="flex-col items-start gap-0.5"
                  >
                    <span className={cn("text-sm", !n.read && "font-semibold")}>{n.title}</span>
                    <span className="text-xs text-muted-foreground">{n.body}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate({ to: "/notifications" })}>
                  View all
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm hover:bg-muted">
                <span className="grid size-6 place-items-center rounded-sm bg-primary font-display text-xs font-bold text-primary-foreground">
                  {roleLabel[role][0]}
                </span>
                <span className="hidden sm:inline">{roleLabel[role]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {demo && (
                  <>
                    <DropdownMenuLabel>Switch demo role</DropdownMenuLabel>
                    {(Object.keys(roleLabel) as Role[]).map((r) => (
                      <DropdownMenuItem
                        key={r}
                        onClick={() => {
                          actions.signInDemo(r);
                          navigate({ to: roleHome[r] });
                        }}
                      >
                        <GraduationCap className="size-4" /> {roleLabel[r]} {r === role && "·"}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        resetDemo();
                        toast.success("Demo data reset");
                      }}
                    >
                      <RotateCcw className="size-4" /> Reset demo data
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem
                  onClick={() => {
                    actions.signOut();
                    navigate({ to: "/" });
                  }}
                >
                  <LogOut className="size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="main" key={path} className="animate-rise flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
