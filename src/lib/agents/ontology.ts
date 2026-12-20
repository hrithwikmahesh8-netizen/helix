// Skill ontology shared by every agent: canonical names, aliases, categories,
// "related" skills (partial credit in matching) and "implies" (inferred skills).
export type SkillCategory =
  | "Languages"
  | "Frontend"
  | "Backend"
  | "Databases"
  | "Data & AI"
  | "Cloud & DevOps"
  | "Mobile"
  | "Testing"
  | "Design"
  | "CS Core";

interface Row {
  name: string;
  cat: SkillCategory;
  aliases?: string[];
  related?: string[];
  implies?: string[];
  /** match the exact capitalisation only (avoids "excel in", "go to") */
  cs?: boolean;
  /** do not match the bare name, only aliases */
  strict?: boolean;
  /** regex source that must NOT follow the match */
  notFollowed?: string;
}

const rows: Row[] = [
  {
    name: "JavaScript",
    cat: "Languages",
    aliases: ["js", "ecmascript", "es6"],
    related: ["TypeScript"],
  },
  {
    name: "TypeScript",
    cat: "Languages",
    aliases: ["ts"],
    implies: ["JavaScript"],
    related: ["JavaScript"],
  },
  { name: "Python", cat: "Languages", aliases: ["py"] },
  { name: "Java", cat: "Languages", aliases: ["core java"], related: ["Kotlin", "C#"] },
  { name: "C++", cat: "Languages", aliases: ["cpp"], related: ["C", "Java"] },
  {
    name: "C",
    cat: "Languages",
    aliases: ["c programming", "c language"],
    strict: true,
    related: ["C++"],
  },
  { name: "C#", cat: "Languages", aliases: ["csharp", "c sharp"], related: ["Java", ".NET"] },
  { name: "Go", cat: "Languages", aliases: ["Golang"], cs: true, strict: true },
  { name: "Kotlin", cat: "Languages", related: ["Java", "Android"] },
  { name: "PHP", cat: "Languages", related: ["Laravel"] },
  { name: "Rust", cat: "Languages", cs: true },
  { name: "Swift", cat: "Languages", cs: true },
  {
    name: "Bash",
    cat: "Languages",
    aliases: ["shell scripting", "shell script"],
    related: ["Linux"],
  },

  {
    name: "React",
    cat: "Frontend",
    aliases: ["react.js", "reactjs", "react js"],
    implies: ["JavaScript"],
    related: ["Next.js", "Vue.js", "Angular"],
    notFollowed: "[ -]native",
  },
  {
    name: "Next.js",
    cat: "Frontend",
    aliases: ["nextjs", "next js"],
    implies: ["React", "JavaScript"],
    related: ["React"],
  },
  {
    name: "Vue.js",
    cat: "Frontend",
    aliases: ["vue", "vuejs"],
    implies: ["JavaScript"],
    related: ["React", "Angular"],
  },
  {
    name: "Angular",
    cat: "Frontend",
    aliases: ["angularjs", "angular.js"],
    implies: ["TypeScript"],
    related: ["React", "Vue.js"],
  },
  { name: "HTML", cat: "Frontend", aliases: ["html5"] },
  { name: "CSS", cat: "Frontend", aliases: ["css3"], related: ["Tailwind", "Sass"] },
  {
    name: "Tailwind",
    cat: "Frontend",
    aliases: ["tailwind css", "tailwindcss"],
    implies: ["CSS"],
    related: ["CSS", "Bootstrap"],
  },
  { name: "Bootstrap", cat: "Frontend", implies: ["CSS"], related: ["Tailwind", "CSS"] },
  { name: "Sass", cat: "Frontend", aliases: ["scss"], implies: ["CSS"] },
  { name: "Redux", cat: "Frontend", implies: ["React"], related: ["React"] },

  {
    name: "Node.js",
    cat: "Backend",
    aliases: ["nodejs", "node js"],
    implies: ["JavaScript"],
    related: ["Express"],
  },
  {
    name: "Express",
    cat: "Backend",
    aliases: ["express.js", "expressjs"],
    implies: ["Node.js", "JavaScript"],
    related: ["Node.js"],
  },
  {
    name: "Spring Boot",
    cat: "Backend",
    aliases: ["springboot", "spring framework", "spring"],
    implies: ["Java"],
    related: ["Java"],
  },
  { name: "Django", cat: "Backend", implies: ["Python"], related: ["Flask", "FastAPI"] },
  { name: "Flask", cat: "Backend", implies: ["Python"], related: ["Django", "FastAPI"] },
  { name: "FastAPI", cat: "Backend", implies: ["Python"], related: ["Flask", "Django"] },
  { name: "Laravel", cat: "Backend", implies: ["PHP"], related: ["PHP"] },
  { name: ".NET", cat: "Backend", aliases: ["dotnet", "asp.net", ".net core"], related: ["C#"] },
  {
    name: "REST",
    cat: "Backend",
    aliases: ["rest api", "rest apis", "restful", "restful api", "restful apis"],
    related: ["GraphQL"],
  },
  { name: "GraphQL", cat: "Backend", related: ["REST"] },
  {
    name: "Microservices",
    cat: "Backend",
    aliases: ["microservice"],
    related: ["System Design", "Docker"],
  },
  {
    name: "System Design",
    cat: "Backend",
    aliases: ["system architecture", "high level design"],
    related: ["Microservices"],
  },

  {
    name: "SQL",
    cat: "Databases",
    aliases: ["structured query language", "t-sql", "pl/sql"],
    related: ["MySQL", "PostgreSQL"],
  },
  { name: "MySQL", cat: "Databases", implies: ["SQL"], related: ["PostgreSQL", "SQL"] },
  {
    name: "PostgreSQL",
    cat: "Databases",
    aliases: ["postgres", "postgresql"],
    implies: ["SQL"],
    related: ["MySQL", "SQL"],
  },
  {
    name: "MongoDB",
    cat: "Databases",
    aliases: ["mongo", "mongoose"],
    related: ["Redis", "Firebase"],
  },
  { name: "Redis", cat: "Databases", related: ["MongoDB"] },
  { name: "SQLite", cat: "Databases", implies: ["SQL"], related: ["MySQL"] },
  { name: "Firebase", cat: "Databases", aliases: ["firestore"], related: ["MongoDB"] },
  {
    name: "Oracle",
    cat: "Databases",
    aliases: ["oracle db", "oracle database"],
    implies: ["SQL"],
    related: ["SQL"],
  },
  {
    name: "DBMS",
    cat: "Databases",
    aliases: ["database management", "database management systems"],
    related: ["SQL"],
  },

  {
    name: "Machine Learning",
    cat: "Data & AI",
    aliases: ["ml"],
    related: ["Deep Learning", "scikit-learn"],
  },
  {
    name: "Deep Learning",
    cat: "Data & AI",
    aliases: ["neural networks", "neural network"],
    implies: ["Machine Learning"],
    related: ["Machine Learning", "TensorFlow", "PyTorch"],
  },
  {
    name: "NLP",
    cat: "Data & AI",
    aliases: ["natural language processing"],
    related: ["Machine Learning", "BERT"],
  },
  { name: "Computer Vision", cat: "Data & AI", aliases: ["opencv"], related: ["Deep Learning"] },
  {
    name: "TensorFlow",
    cat: "Data & AI",
    aliases: ["keras"],
    implies: ["Machine Learning", "Python"],
    related: ["PyTorch"],
  },
  {
    name: "PyTorch",
    cat: "Data & AI",
    implies: ["Machine Learning", "Python"],
    related: ["TensorFlow"],
  },
  {
    name: "scikit-learn",
    cat: "Data & AI",
    aliases: ["sklearn", "scikit learn"],
    implies: ["Machine Learning", "Python"],
  },
  {
    name: "BERT",
    cat: "Data & AI",
    aliases: ["sentence-bert", "sbert", "distilbert"],
    implies: ["NLP"],
    related: ["NLP"],
  },
  { name: "Pandas", cat: "Data & AI", implies: ["Python"], related: ["NumPy"] },
  { name: "NumPy", cat: "Data & AI", implies: ["Python"], related: ["Pandas"] },
  {
    name: "Data Analysis",
    cat: "Data & AI",
    aliases: ["data analytics", "data analyst"],
    related: ["Excel", "Power BI", "Tableau", "SQL"],
  },
  {
    name: "Statistics",
    cat: "Data & AI",
    aliases: ["statistical analysis"],
    related: ["Data Analysis"],
  },
  { name: "Power BI", cat: "Data & AI", aliases: ["powerbi"], related: ["Tableau", "Excel"] },
  { name: "Tableau", cat: "Data & AI", related: ["Power BI"] },
  {
    name: "Excel",
    cat: "Data & AI",
    aliases: ["Microsoft Excel", "MS Excel", "Advanced Excel"],
    cs: true,
    related: ["Power BI"],
  },

  {
    name: "Docker",
    cat: "Cloud & DevOps",
    aliases: ["containers", "dockerfile"],
    related: ["Kubernetes"],
  },
  {
    name: "Kubernetes",
    cat: "Cloud & DevOps",
    aliases: ["k8s"],
    implies: ["Docker"],
    related: ["Docker"],
  },
  {
    name: "AWS",
    cat: "Cloud & DevOps",
    aliases: ["amazon web services", "ec2", "s3", "lambda"],
    related: ["Azure", "GCP"],
  },
  { name: "Azure", cat: "Cloud & DevOps", aliases: ["microsoft azure"], related: ["AWS", "GCP"] },
  {
    name: "GCP",
    cat: "Cloud & DevOps",
    aliases: ["google cloud", "google cloud platform"],
    related: ["AWS", "Azure"],
  },
  { name: "Linux", cat: "Cloud & DevOps", aliases: ["ubuntu", "unix"], related: ["Bash"] },
  {
    name: "CI/CD",
    cat: "Cloud & DevOps",
    aliases: ["cicd", "github actions", "jenkins", "gitlab ci"],
    related: ["Git", "Docker"],
  },
  {
    name: "Git",
    cat: "Cloud & DevOps",
    aliases: ["github", "gitlab", "version control"],
    related: ["CI/CD"],
  },
  {
    name: "Terraform",
    cat: "Cloud & DevOps",
    aliases: ["infrastructure as code"],
    related: ["AWS"],
  },

  { name: "Flutter", cat: "Mobile", aliases: ["dart"], related: ["React Native", "Android"] },
  {
    name: "React Native",
    cat: "Mobile",
    aliases: ["react-native"],
    implies: ["React", "JavaScript"],
    related: ["Flutter", "React"],
  },
  {
    name: "Android",
    cat: "Mobile",
    aliases: ["android development", "android studio"],
    related: ["Kotlin", "Java"],
  },

  { name: "Jest", cat: "Testing", related: ["Cypress"] },
  { name: "Cypress", cat: "Testing", related: ["Jest", "Selenium"] },
  { name: "Selenium", cat: "Testing", related: ["Cypress"] },
  { name: "JUnit", cat: "Testing", implies: ["Java"], related: ["Jest"] },
  { name: "Pytest", cat: "Testing", implies: ["Python"], related: ["JUnit"] },

  { name: "Figma", cat: "Design", related: ["UI/UX"] },
  {
    name: "UI/UX",
    cat: "Design",
    aliases: ["ux design", "ui design", "ui ux", "user experience"],
    related: ["Figma"],
  },

  {
    name: "Data Structures",
    cat: "CS Core",
    aliases: ["dsa", "data structure"],
    related: ["Algorithms"],
  },
  {
    name: "Algorithms",
    cat: "CS Core",
    aliases: ["algorithm", "problem solving"],
    related: ["Data Structures"],
  },
  {
    name: "OOP",
    cat: "CS Core",
    aliases: ["object oriented programming", "object-oriented programming", "object oriented"],
    related: ["Java", "C++"],
  },
  { name: "Operating Systems", cat: "CS Core", aliases: ["os concepts"], related: ["Linux"] },
  { name: "Computer Networks", cat: "CS Core", aliases: ["networking"] },
  { name: "Agile", cat: "CS Core", aliases: ["scrum", "kanban"] },
];

export interface SkillDef {
  name: string;
  category: SkillCategory;
  aliases: string[];
  related: string[];
  implies: string[];
}

export const ONTOLOGY: SkillDef[] = rows.map((r) => ({
  name: r.name,
  category: r.cat,
  aliases: r.aliases ?? [],
  related: r.related ?? [],
  implies: r.implies ?? [],
}));

const BY_KEY = new Map<string, SkillDef>(ONTOLOGY.map((d) => [d.name.toLowerCase(), d]));

export const SKILL_NAMES = ONTOLOGY.map((d) => d.name);
/** The skills offered as one-tap chips in onboarding and profile editing. */
export const POPULAR_SKILLS = [
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "C++",
  "SQL",
  "React",
  "Node.js",
  "Express",
  "HTML",
  "CSS",
  "Tailwind",
  "Next.js",
  "Angular",
  "Vue.js",
  "Spring Boot",
  "Django",
  "Flask",
  "REST",
  "GraphQL",
  "MySQL",
  "PostgreSQL",
  "MongoDB",
  "Redis",
  "Git",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "Linux",
  "CI/CD",
  "Machine Learning",
  "NLP",
  "TensorFlow",
  "PyTorch",
  "Pandas",
  "NumPy",
  "Excel",
  "Power BI",
  "Tableau",
  "Data Structures",
  "Algorithms",
  "OOP",
  "System Design",
  "Figma",
  "Flutter",
  "React Native",
  "Agile",
];

export const getSkill = (name: string): SkillDef | undefined =>
  BY_KEY.get(name.trim().toLowerCase());
export const categoryOf = (name: string): SkillCategory | "Other" =>
  getSkill(name)?.category ?? "Other";
export const relatedOf = (name: string): string[] => getSkill(name)?.related ?? [];

/** Skills implied by a skill, transitively (Next.js → React → JavaScript). */
export function impliedBy(name: string, seen = new Set<string>()): string[] {
  const def = getSkill(name);
  if (!def) return [];
  const out: string[] = [];
  for (const i of def.implies) {
    if (seen.has(i)) continue;
    seen.add(i);
    out.push(i, ...impliedBy(i, seen));
  }
  return [...new Set(out)];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const compiled = rows.map((r) => {
  const names = [...(r.strict ? [] : [r.name]), ...(r.aliases ?? [])].sort(
    (a, b) => b.length - a.length,
  );
  const body = names.map(escapeRe).join("|");
  // Boundary without look-behind (older Safari): consume one char before the term.
  const re = new RegExp(
    `(^|[^A-Za-z0-9+#.\\-])(${body})(?![A-Za-z0-9+#]${r.notFollowed ? `|${r.notFollowed}` : ""})`,
    r.cs ? "g" : "gi",
  );
  return { name: r.name, re };
});

export interface SkillHit {
  name: string;
  category: SkillCategory;
  /** character offsets of each mention in the scanned text */
  positions: number[];
}

/** Scan text for every ontology skill (alias aware). */
export function scanSkills(text: string): SkillHit[] {
  const hits: SkillHit[] = [];
  for (const c of compiled) {
    c.re.lastIndex = 0;
    const positions: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = c.re.exec(text))) {
      positions.push(m.index + (m[1]?.length ?? 0));
      if (m[0].length === 0) c.re.lastIndex++;
    }
    if (positions.length)
      hits.push({ name: c.name, category: BY_KEY.get(c.name.toLowerCase())!.category, positions });
  }
  return hits;
}
