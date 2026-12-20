import { Building2, CalendarCheck, GraduationCap, Shield } from "lucide-react";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

const all: { id: Role; label: string; icon: typeof Shield }[] = [
  { id: "student", label: "Student", icon: GraduationCap },
  { id: "hr", label: "HR / Company", icon: Building2 },
  { id: "placement", label: "Placement Cell", icon: CalendarCheck },
  { id: "admin", label: "Admin", icon: Shield },
];

export function RolePicker({
  value,
  onChange,
  roles,
}: {
  value: Role;
  onChange: (r: Role) => void;
  roles?: Role[];
}) {
  const list = roles ? all.filter((r) => roles.includes(r.id)) : all;
  return (
    <div
      role="radiogroup"
      aria-label="Role"
      className={cn("grid gap-2", list.length === 3 ? "grid-cols-3" : "grid-cols-2")}
    >
      {list.map((r) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === r.id}
          key={r.id}
          onClick={() => onChange(r.id)}
          className={cn(
            "flex items-center gap-2 rounded-md border px-3 py-3 text-left text-sm transition-colors",
            value === r.id
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border text-muted-foreground hover:border-foreground/30",
          )}
        >
          <r.icon className={cn("size-4 shrink-0", value === r.id && "text-primary")} /> {r.label}
        </button>
      ))}
    </div>
  );
}
