// ATS-friendly resume generator: single column, standard headings, plain bullets.
import type { StudentProfile } from "./types";

export interface BuiltResume {
  text: string;
  sections: { title: string; lines: string[] }[];
}

export function buildResume(p: StudentProfile): BuiltResume {
  const contact = [p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | ");
  const sections: BuiltResume["sections"] = [];
  if (p.headline) sections.push({ title: "Summary", lines: [p.headline] });
  sections.push({
    title: "Education",
    lines: [
      `${p.degree ? `${p.degree} ` : ""}${p.branch.replace(/^B\.Tech\s*/i, "") || p.branch}, ${p.college} (${p.gradYear - 4}–${p.gradYear}) — CGPA ${p.cgpa}`,
    ],
  });
  if (p.experience.some((e) => e.role || e.company)) {
    sections.push({
      title: "Experience",
      lines: p.experience
        .filter((e) => e.role || e.company)
        .flatMap((e) => [
          `${e.role}, ${e.company} (${e.duration})`,
          ...(e.description ? [`- ${e.description}`] : []),
        ]),
    });
  }
  if (p.projects.some((x) => x.title)) {
    sections.push({
      title: "Projects",
      lines: p.projects
        .filter((x) => x.title)
        .flatMap((x) => [
          `${x.title}${x.description ? ` — ${x.description}` : ""}${x.link ? ` (${x.link})` : ""}`,
        ]),
    });
  }
  if (p.skills.length) sections.push({ title: "Skills", lines: [p.skills.join(", ")] });
  const text = [
    p.name.toUpperCase(),
    contact,
    "",
    ...sections.flatMap((s) => [s.title.toUpperCase(), ...s.lines, ""]),
  ]
    .join("\n")
    .trim();
  return { text, sections };
}
