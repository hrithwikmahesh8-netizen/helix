// Aptitude question bank used by HR-created tests. Questions are generic,
// original practice items. Correct answers are stored as text so options can be
// shuffled per attempt.
import type { AptitudeQuestion } from "./types";

type Q = [string, AptitudeQuestion["category"], string, string[], string, string?];
const raw: Q[] = [
  [
    "q1",
    "Quantitative",
    "A train 120 m long passes a pole in 6 seconds. What is its speed in km/h?",
    ["60", "72", "80", "90"],
    "72",
    "120 m / 6 s = 20 m/s = 72 km/h.",
  ],
  [
    "q2",
    "Quantitative",
    "If 20% of a number is 50, what is the number?",
    ["150", "200", "250", "300"],
    "250",
    "50 ÷ 0.2 = 250.",
  ],
  [
    "q3",
    "Quantitative",
    "Two numbers are in the ratio 3:5 and their sum is 64. What is the larger number?",
    ["24", "32", "40", "44"],
    "40",
    "64 × 5/8 = 40.",
  ],
  [
    "q4",
    "Quantitative",
    "Simple interest on ₹5,000 at 8% per annum for 3 years is:",
    ["₹1,000", "₹1,200", "₹1,400", "₹1,600"],
    "₹1,200",
    "5000 × 8 × 3 / 100 = 1200.",
  ],
  [
    "q5",
    "Quantitative",
    "The average of 5 numbers is 24. If one number, 30, is removed, the average of the rest is:",
    ["21", "22", "22.5", "23"],
    "22.5",
    "(120 − 30) / 4 = 22.5.",
  ],
  [
    "q6",
    "Quantitative",
    "A can finish a job in 12 days and B in 18 days. Working together they finish it in:",
    ["6.6 days", "7.2 days", "8 days", "9 days"],
    "7.2 days",
    "1/12 + 1/18 = 5/36 → 36/5 = 7.2.",
  ],
  [
    "q7",
    "Quantitative",
    "An item bought for ₹400 is sold at 20% profit. The selling price is:",
    ["₹440", "₹460", "₹480", "₹500"],
    "₹480",
    "400 × 1.2 = 480.",
  ],
  [
    "q8",
    "Quantitative",
    "Find the next term: 2, 6, 12, 20, 30, ?",
    ["40", "42", "44", "46"],
    "42",
    "Differences grow by 2: +4, +6, +8, +10, +12.",
  ],
  [
    "q9",
    "Logical",
    "All roses are flowers. Some flowers fade quickly. Which statement must be true?",
    [
      "Some roses fade quickly",
      "All flowers are roses",
      "Roses are flowers",
      "No rose fades quickly",
    ],
    "Roses are flowers",
    "Only the first premise is certain.",
  ],
  [
    "q10",
    "Logical",
    "Choose the odd one out.",
    ["Python", "Java", "HTML", "C++"],
    "HTML",
    "HTML is a markup language; the others are programming languages.",
  ],
  [
    "q11",
    "Logical",
    "If CAT is coded 3120 (C=3, A=1, T=20), then DOG is coded:",
    ["4157", "41507", "4167", "4147"],
    "4157",
    "D=4, O=15, G=7.",
  ],
  [
    "q12",
    "Logical",
    "A is taller than B, B is taller than C, D is shorter than C. Who is the shortest?",
    ["A", "B", "C", "D"],
    "D",
    "A > B > C > D.",
  ],
  [
    "q13",
    "Logical",
    "A man walks 5 km north, turns right and walks 3 km, turns right again and walks 5 km. How far is he from the start?",
    ["3 km", "5 km", "8 km", "0 km"],
    "3 km",
    "He ends 3 km east of the start.",
  ],
  [
    "q14",
    "Logical",
    "Find the next letter: Z, X, V, T, ?",
    ["Q", "R", "S", "P"],
    "R",
    "Every second letter going backwards.",
  ],
  [
    "q15",
    "Logical",
    "If it rains, the match is cancelled. The match was not cancelled. What follows?",
    ["It rained", "It did not rain", "The match was played in rain", "Cannot be determined"],
    "It did not rain",
    "Contrapositive of the rule.",
  ],
  [
    "q16",
    "Logical",
    "Pointing to a man, a woman says: “He is the son of my mother’s only brother.” The man is her:",
    ["Cousin", "Brother", "Uncle", "Nephew"],
    "Cousin",
    "Her mother’s brother’s son is her cousin.",
  ],
  [
    "q17",
    "Verbal",
    "Choose the synonym of “meticulous”.",
    ["Careless", "Thorough", "Quick", "Lazy"],
    "Thorough",
  ],
  [
    "q18",
    "Verbal",
    "Choose the antonym of “scarce”.",
    ["Rare", "Plentiful", "Limited", "Meagre"],
    "Plentiful",
  ],
  [
    "q19",
    "Verbal",
    "Fill in the blank: She has been working here ___ 2019.",
    ["since", "for", "from", "by"],
    "since",
    "“Since” marks a starting point in time.",
  ],
  [
    "q20",
    "Verbal",
    "Choose the grammatically correct sentence.",
    [
      "He don’t like coffee",
      "He doesn’t likes coffee",
      "He doesn’t like coffee",
      "He not like coffee",
    ],
    "He doesn’t like coffee",
  ],
  [
    "q21",
    "Verbal",
    "One word for “a person who loves books”:",
    ["Bibliophile", "Philanthropist", "Misanthrope", "Pedant"],
    "Bibliophile",
  ],
  [
    "q22",
    "Verbal",
    "The idiom “break the ice” means:",
    [
      "Start a conversation in an awkward setting",
      "Damage something cold",
      "End an argument",
      "Stay calm under pressure",
    ],
    "Start a conversation in an awkward setting",
  ],
  [
    "q23",
    "Technical",
    "What is the time complexity of binary search on a sorted array?",
    ["O(n)", "O(log n)", "O(n log n)", "O(1)"],
    "O(log n)",
  ],
  [
    "q24",
    "Technical",
    "A stack follows which ordering principle?",
    ["FIFO", "LIFO", "Random", "Priority"],
    "LIFO",
  ],
  [
    "q25",
    "Technical",
    "Which SQL clause filters groups after aggregation?",
    ["WHERE", "HAVING", "GROUP BY", "ORDER BY"],
    "HAVING",
  ],
  [
    "q26",
    "Technical",
    "Which HTTP status code means “resource not found”?",
    ["200", "301", "404", "500"],
    "404",
  ],
  [
    "q27",
    "Technical",
    "Which is NOT a pillar of object-oriented programming?",
    ["Encapsulation", "Polymorphism", "Compilation", "Inheritance"],
    "Compilation",
  ],
  [
    "q28",
    "Technical",
    "Worst-case time complexity of quicksort is:",
    ["O(n log n)", "O(n²)", "O(n)", "O(log n)"],
    "O(n²)",
  ],
  [
    "q29",
    "Technical",
    "Which Git command merges another branch into the current one?",
    ["git fetch", "git merge", "git init", "git stash"],
    "git merge",
  ],
  [
    "q30",
    "Technical",
    "Breadth-first search uses which data structure?",
    ["Stack", "Queue", "Heap", "Binary tree"],
    "Queue",
  ],
  [
    "q31",
    "Technical",
    "Which React hook stores component state?",
    ["useEffect", "useState", "useRef", "useMemo"],
    "useState",
  ],
  [
    "q32",
    "Technical",
    "In ACID, the letter “I” stands for:",
    ["Integrity", "Isolation", "Idempotence", "Indexing"],
    "Isolation",
  ],
];

export const QUESTION_BANK: AptitudeQuestion[] = raw.map(
  ([id, category, text, options, answer, explanation]) => ({
    id,
    category,
    text,
    options,
    answer,
    ...(explanation ? { explanation } : {}),
  }),
);
export const CATEGORIES: AptitudeQuestion["category"][] = [
  "Quantitative",
  "Logical",
  "Verbal",
  "Technical",
];

/** Pick `perCategory[cat]` questions from the bank, in bank order. */
export function pickQuestions(
  perCategory: Partial<Record<AptitudeQuestion["category"], number>>,
): AptitudeQuestion[] {
  return CATEGORIES.flatMap((c) =>
    QUESTION_BANK.filter((q) => q.category === c).slice(0, perCategory[c] ?? 0),
  );
}

export function shuffled<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function scoreAttempt(questions: AptitudeQuestion[], answers: Record<string, string>) {
  const correct = questions.filter((q) => answers[q.id] === q.answer).length;
  return {
    correct,
    total: questions.length,
    percent: questions.length ? Math.round((correct / questions.length) * 100) : 0,
  };
}
