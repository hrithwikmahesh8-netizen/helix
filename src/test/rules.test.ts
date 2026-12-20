import { describe, expect, it } from "vitest";
import { computeMatch } from "@/lib/matching";
import { analyzeResume } from "@/lib/ats";

describe("computeMatch", () => {
  it("weights required skills at 85% and nice-to-have at 15%", () => {
    const r = computeMatch(["react", "SQL"], ["React", "SQL", "Docker", "AWS"], ["Figma"]);
    expect(r.score).toBe(43);
    expect(r.missing).toEqual(["Docker", "AWS"]);
  });
  it("gives 100 when all required and nice-to-have skills match", () => {
    expect(computeMatch(["A", "B"], ["A"], ["B"]).score).toBe(100);
  });
});

describe("analyzeResume", () => {
  it("reports missing target keywords", () => {
    const r = analyzeResume("Skills: React, Python. Education: B.Tech", ["React", "Docker"]);
    expect(r.missingKeywords).toEqual(["Docker"]);
    expect(r.categories.find((c) => c.key === "keywords")!.score).toBe(50);
  });
});
