// Curated skill dictionary used for rule-based skill extraction (NOT machine learning).
// Format: [canonical name, category, [aliases...], strict?]
// "strict" skills (very short / common-word names) are only matched inside a Skills section or comma-separated lists.
const RAW: [string, string, string[], boolean?][] = [
  // Programming languages
  ["Python", "Languages", ["python", "python3"]],
  ["Java", "Languages", ["java"]],
  ["JavaScript", "Languages", ["javascript", "js", "ecmascript", "es6"]],
  ["TypeScript", "Languages", ["typescript", "ts"]],
  ["C++", "Languages", ["c++", "cpp"]],
  ["C#", "Languages", ["c#", "csharp"]],
  ["C", "Languages", ["c"], true],
  ["Go", "Languages", ["go", "golang"], true],
  ["R", "Languages", ["r"], true],
  ["Rust", "Languages", ["rust"]],
  ["PHP", "Languages", ["php"]],
  ["Kotlin", "Languages", ["kotlin"]],
  ["Swift", "Languages", ["swift"]],
  ["Dart", "Languages", ["dart"]],
  ["Ruby", "Languages", ["ruby"]],
  ["MATLAB", "Languages", ["matlab"]],
  ["Scala", "Languages", ["scala"]],
  ["Bash", "Languages", ["bash", "shell scripting", "shell"]],
  ["Embedded C", "Languages", ["embedded c"]],
  // Web frontend
  ["HTML", "Web", ["html", "html5"]],
  ["CSS", "Web", ["css", "css3"]],
  ["React", "Web", ["react", "reactjs", "react.js"]],
  ["Angular", "Web", ["angular", "angularjs"]],
  ["Vue.js", "Web", ["vue", "vuejs", "vue.js"]],
  ["Next.js", "Web", ["next.js", "nextjs"]],
  ["Redux", "Web", ["redux"]],
  ["Tailwind CSS", "Web", ["tailwind", "tailwindcss", "tailwind css"]],
  ["Bootstrap", "Web", ["bootstrap"]],
  ["jQuery", "Web", ["jquery"]],
  ["Sass", "Web", ["sass", "scss"]],
  ["Vite", "Web", ["vite"]],
  ["Webpack", "Web", ["webpack"]],
  ["Responsive Design", "Web", ["responsive design", "responsive web design"]],
  // Backend
  ["Node.js", "Backend", ["node.js", "nodejs", "node js", "node"]],
  ["Express.js", "Backend", ["express", "express.js", "expressjs"]],
  ["Django", "Backend", ["django"]],
  ["Flask", "Backend", ["flask"]],
  ["FastAPI", "Backend", ["fastapi"]],
  ["Spring Boot", "Backend", ["spring boot", "springboot", "spring"]],
  ["ASP.NET", "Backend", ["asp.net", ".net", "dotnet", ".net core"]],
  ["Laravel", "Backend", ["laravel"]],
  [
    "REST API",
    "Backend",
    ["rest api", "rest apis", "restful", "restful api", "restful apis", "rest"],
  ],
  ["GraphQL", "Backend", ["graphql"]],
  ["Microservices", "Backend", ["microservices", "microservice"]],
  ["JWT", "Backend", ["jwt", "json web token"]],
  ["WebSockets", "Backend", ["websocket", "websockets", "socket.io"]],
  ["Authentication", "Backend", ["oauth", "oauth2", "authentication"]],
  // Databases
  ["SQL", "Databases", ["sql"]],
  ["MySQL", "Databases", ["mysql"]],
  ["PostgreSQL", "Databases", ["postgresql", "postgres"]],
  ["MongoDB", "Databases", ["mongodb", "mongo"]],
  ["SQLite", "Databases", ["sqlite"]],
  ["Redis", "Databases", ["redis"]],
  ["Firebase", "Databases", ["firebase", "firestore"]],
  ["Oracle", "Databases", ["oracle", "oracle db"]],
  ["NoSQL", "Databases", ["nosql"]],
  ["Database Design", "Databases", ["database design", "dbms", "normalization", "er diagram"]],
  ["Elasticsearch", "Databases", ["elasticsearch"]],
  // Data / AI / ML
  ["Machine Learning", "Data & AI", ["machine learning", "ml"]],
  ["Deep Learning", "Data & AI", ["deep learning"]],
  ["NLP", "Data & AI", ["nlp", "natural language processing"]],
  ["Computer Vision", "Data & AI", ["computer vision"]],
  ["OpenCV", "Data & AI", ["opencv", "cv2"]],
  ["TensorFlow", "Data & AI", ["tensorflow"]],
  ["PyTorch", "Data & AI", ["pytorch"]],
  ["Keras", "Data & AI", ["keras"]],
  ["scikit-learn", "Data & AI", ["scikit-learn", "sklearn", "scikit learn"]],
  ["Pandas", "Data & AI", ["pandas"]],
  ["NumPy", "Data & AI", ["numpy"]],
  ["Matplotlib", "Data & AI", ["matplotlib"]],
  ["spaCy", "Data & AI", ["spacy"]],
  ["NLTK", "Data & AI", ["nltk"]],
  ["Hugging Face", "Data & AI", ["hugging face", "huggingface", "transformers"]],
  [
    "Data Analysis",
    "Data & AI",
    ["data analysis", "data analytics", "exploratory data analysis", "eda"],
  ],
  ["Data Visualization", "Data & AI", ["data visualization", "data visualisation"]],
  ["Statistics", "Data & AI", ["statistics", "statistical analysis"]],
  ["Power BI", "Data & AI", ["power bi", "powerbi"]],
  ["Tableau", "Data & AI", ["tableau"]],
  ["Excel", "Data & AI", ["excel", "ms excel", "microsoft excel", "advanced excel"]],
  ["Data Mining", "Data & AI", ["data mining"]],
  ["Big Data", "Data & AI", ["big data"]],
  ["Apache Spark", "Data & AI", ["spark", "pyspark", "apache spark"]],
  ["Hadoop", "Data & AI", ["hadoop"]],
  ["ETL", "Data & AI", ["etl"]],
  ["TF-IDF", "Data & AI", ["tf-idf", "tfidf"]],
  [
    "Generative AI",
    "Data & AI",
    ["generative ai", "llm", "llms", "large language models", "prompt engineering"],
  ],
  ["YOLO", "Data & AI", ["yolo", "yolov5", "yolov8"]],
  ["Jupyter", "Data & AI", ["jupyter", "jupyter notebook"]],
  // DevOps / Cloud / Tools
  ["Git", "DevOps & Tools", ["git"]],
  ["GitHub", "DevOps & Tools", ["github"]],
  ["GitLab", "DevOps & Tools", ["gitlab"]],
  ["Docker", "DevOps & Tools", ["docker"]],
  ["Kubernetes", "DevOps & Tools", ["kubernetes", "k8s"]],
  [
    "CI/CD",
    "DevOps & Tools",
    ["ci/cd", "cicd", "continuous integration", "jenkins", "github actions"],
  ],
  ["Linux", "DevOps & Tools", ["linux", "ubuntu", "unix"]],
  ["AWS", "Cloud", ["aws", "amazon web services", "ec2", "s3"]],
  ["Azure", "Cloud", ["azure"]],
  ["Google Cloud", "Cloud", ["gcp", "google cloud", "google cloud platform"]],
  ["Terraform", "DevOps & Tools", ["terraform"]],
  ["Postman", "DevOps & Tools", ["postman"]],
  ["Jira", "DevOps & Tools", ["jira"]],
  ["VS Code", "DevOps & Tools", ["vs code", "vscode", "visual studio code"]],
  ["Figma", "Design", ["figma"]],
  ["UI/UX Design", "Design", ["ui/ux", "ux design", "ui design", "user experience", "wireframing"]],
  ["Nginx", "DevOps & Tools", ["nginx"]],
  ["Networking", "DevOps & Tools", ["networking", "computer networks", "tcp/ip"]],
  // Testing
  ["Unit Testing", "Testing", ["unit testing", "unit tests"]],
  ["Jest", "Testing", ["jest"]],
  ["Selenium", "Testing", ["selenium"]],
  ["Pytest", "Testing", ["pytest"]],
  ["JUnit", "Testing", ["junit"]],
  ["Manual Testing", "Testing", ["manual testing", "test cases", "qa testing"]],
  ["Cypress", "Testing", ["cypress"]],
  ["Test Automation", "Testing", ["test automation", "automation testing"]],
  // Mobile
  ["Android", "Mobile", ["android", "android studio"]],
  ["iOS", "Mobile", ["ios"]],
  ["Flutter", "Mobile", ["flutter"]],
  ["React Native", "Mobile", ["react native"]],
  // Embedded / Robotics / IoT
  ["Raspberry Pi", "Embedded & Robotics", ["raspberry pi"]],
  ["Arduino", "Embedded & Robotics", ["arduino"]],
  ["ESP32", "Embedded & Robotics", ["esp32", "esp8266"]],
  ["Embedded Systems", "Embedded & Robotics", ["embedded systems", "embedded"]],
  ["IoT", "Embedded & Robotics", ["iot", "internet of things"]],
  ["ROS", "Embedded & Robotics", ["ros", "ros2"], true],
  ["Robotics", "Embedded & Robotics", ["robotics"]],
  ["MQTT", "Embedded & Robotics", ["mqtt"]],
  ["PLC", "Embedded & Robotics", ["plc"]],
  [
    "Microcontrollers",
    "Embedded & Robotics",
    ["microcontroller", "microcontrollers", "stm32", "arduino uno"],
  ],
  ["Verilog", "Embedded & Robotics", ["verilog", "vhdl"]],
  ["RTOS", "Embedded & Robotics", ["rtos", "freertos"]],
  // CS fundamentals
  [
    "Data Structures",
    "CS Fundamentals",
    ["data structures", "dsa", "data structures and algorithms"],
  ],
  ["Algorithms", "CS Fundamentals", ["algorithms", "algorithm design"]],
  [
    "OOP",
    "CS Fundamentals",
    ["oop", "oops", "object oriented programming", "object-oriented programming"],
  ],
  ["Operating Systems", "CS Fundamentals", ["operating systems", "operating system"]],
  ["System Design", "CS Fundamentals", ["system design"]],
  ["Design Patterns", "CS Fundamentals", ["design patterns"]],
  ["Problem Solving", "CS Fundamentals", ["problem solving", "competitive programming"]],
  // Security
  [
    "Cybersecurity",
    "Security",
    ["cybersecurity", "cyber security", "information security", "network security"],
  ],
  ["Penetration Testing", "Security", ["penetration testing", "ethical hacking"]],
  ["Cryptography", "Security", ["cryptography", "encryption"]],
  // Methodologies & soft skills
  ["Agile", "Methodologies", ["agile", "scrum", "kanban"]],
  ["SDLC", "Methodologies", ["sdlc", "software development life cycle"]],
  ["Communication", "Soft Skills", ["communication", "communication skills"]],
  ["Teamwork", "Soft Skills", ["teamwork", "team player", "collaboration"]],
  ["Leadership", "Soft Skills", ["leadership", "team lead", "team leadership"]],
  ["Time Management", "Soft Skills", ["time management"]],
  [
    "Critical Thinking",
    "Soft Skills",
    ["critical thinking", "analytical skills", "analytical thinking"],
  ],
  // Business / office
  ["Digital Marketing", "Business", ["digital marketing", "seo", "social media marketing"]],
  ["Project Management", "Business", ["project management"]],
  ["Technical Writing", "Business", ["technical writing", "documentation"]],
  ["Customer Support", "Business", ["customer support", "customer service"]],
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");

export const SKILLS = RAW.map(([name, category, aliases, strict = false]) => {
  const base = strict
    ? [name, ...aliases.flatMap((a) => [a.charAt(0).toUpperCase() + a.slice(1), a.toUpperCase()])] // case-sensitive: "Go", "C", "R"
    : [name.toLowerCase(), ...aliases];
  const alts = [...new Set(base)].sort((a, b) => b.length - a.length).map(escapeRe);
  // Not preceded/followed by letters or digits; "+" and "#" count as part of a word so "Java" != "Java#".
  const re = new RegExp(
    `(?<![A-Za-z0-9])(?:${alts.join("|")})(?![A-Za-z0-9]|\\+|#)`,
    strict ? "g" : "gi",
  );
  return { name, category, strict, re, aliases: alts };
});

export const SKILL_BY_NAME = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]));
export const ALL_SKILL_NAMES = SKILLS.map((s) => s.name);

// Canonicalise a user-typed skill ("reactjs" -> "React"). Unknown skills are kept as typed (trimmed, title-cased lightly).
export function canonicalSkill(raw: any): string | null {
  const t = String(raw || "").trim();
  if (!t) return null;
  for (const s of SKILLS) {
    if (s.name.toLowerCase() === t.toLowerCase()) return s.name;
  }
  for (const s of SKILLS) {
    if (s.strict) continue;
    if (s.aliases.includes(escapeRe(t.toLowerCase()))) return s.name;
    if (s.strict && s.aliases.some((a) => a.toLowerCase() === escapeRe(t.toLowerCase())))
      return s.name;
  }
  return t.length > 60 ? t.slice(0, 60) : t;
}
export const canonicalList = (arr: any): string[] =>
  [...new Set((arr || []).map(canonicalSkill).filter(Boolean))] as string[];

// Extract skills from free text. `skillsSectionText` enables strict skills (C, R, Go...).
export function extractSkills(
  text: any,
  skillsSectionText = "",
): { name: string; category: any; count: number }[] {
  const found = new Map();
  const lower = text || "";
  for (const s of SKILLS) {
    if (s.strict) continue;
    s.re.lastIndex = 0;
    const m = lower.match(s.re);
    if (m) found.set(s.name, m.length);
  }
  const strictHay = skillsSectionText || "";
  for (const s of SKILLS) {
    if (!s.strict) continue;
    s.re.lastIndex = 0;
    const m = strictHay.match(s.re);
    if (m) found.set(s.name, m.length);
  }
  return [...found.entries()].map(([name, count]) => ({
    name,
    category: SKILL_BY_NAME.get(name.toLowerCase())?.category,
    count,
  }));
}

// Role profiles used by the ATS "job-relevant skills" component when no job is selected.
export const ROLE_PROFILES = [
  {
    role: "Full-Stack / Web Developer",
    core: [
      "JavaScript",
      "HTML",
      "CSS",
      "React",
      "Node.js",
      "SQL",
      "REST API",
      "Git",
      "MongoDB",
      "TypeScript",
    ],
  },
  {
    role: "Backend / Java Developer",
    core: [
      "Java",
      "Spring Boot",
      "SQL",
      "REST API",
      "MySQL",
      "Git",
      "Data Structures",
      "OOP",
      "Microservices",
      "Docker",
    ],
  },
  {
    role: "Data Analyst",
    core: [
      "Python",
      "SQL",
      "Excel",
      "Pandas",
      "Data Visualization",
      "Power BI",
      "Statistics",
      "Tableau",
      "Data Analysis",
      "NumPy",
    ],
  },
  {
    role: "ML / AI Engineer",
    core: [
      "Python",
      "Machine Learning",
      "Deep Learning",
      "TensorFlow",
      "PyTorch",
      "scikit-learn",
      "Pandas",
      "NumPy",
      "NLP",
      "Git",
    ],
  },
  {
    role: "Embedded / Robotics Engineer",
    core: [
      "C",
      "C++",
      "Embedded Systems",
      "Microcontrollers",
      "Arduino",
      "Raspberry Pi",
      "IoT",
      "Python",
      "Robotics",
      "RTOS",
    ],
  },
  {
    role: "DevOps / Cloud Engineer",
    core: [
      "Linux",
      "Docker",
      "Kubernetes",
      "AWS",
      "CI/CD",
      "Git",
      "Bash",
      "Terraform",
      "Python",
      "Networking",
    ],
  },
  {
    role: "QA / Test Engineer",
    core: [
      "Manual Testing",
      "Selenium",
      "Test Automation",
      "SQL",
      "Java",
      "Postman",
      "Jira",
      "Agile",
      "Unit Testing",
      "Python",
    ],
  },
  {
    role: "Mobile App Developer",
    core: [
      "Flutter",
      "Dart",
      "Android",
      "Kotlin",
      "Firebase",
      "REST API",
      "Git",
      "React Native",
      "UI/UX Design",
      "Java",
    ],
  },
];
