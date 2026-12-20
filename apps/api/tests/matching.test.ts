import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login } from "./helpers.js";
import { computeMatch, tfidfCosine, tokenize } from "../src/services/matcher.js";

before(setup);
after(teardown);

const job = {
  title: "Full Stack Developer",
  description: "React Node.js MySQL REST API developer",
  requiredSkills: ["React", "Node.js", "MySQL", "REST API"],
  minCgpa: 7,
  eligibleDegrees: ["B.Tech"],
  eligibleYears: [2026],
  deadline: "2999-01-01",
  status: "open",
};
const stu = {
  cgpa: 8,
  degree: "B.Tech",
  graduationYear: 2026,
  skills: ["React", "Node.js"],
  text: "built a react node app",
  headline: "",
};

describe("TF-IDF & cosine", () => {
  test("tokenizer keeps tech tokens, drops stop words", () => {
    const t = tokenize("Experience with C++ and Node.js in the team");
    assert.ok(t.includes("cpp") && t.includes("nodejs") && !t.includes("the"));
  });
  test("identical text ≈ 1, unrelated text ≈ 0, related in between", () => {
    assert.ok(tfidfCosine("react node mysql api", "react node mysql api") > 0.99);
    assert.ok(tfidfCosine("react node mysql", "plumbing welding carpentry") < 0.05);
    const mid = tfidfCosine("react node developer", "react developer with python");
    assert.ok(mid > 0.1 && mid < 0.99);
  });
});

describe("match calculation", () => {
  test("matched/missing skills and 0-100 score", () => {
    const m = computeMatch({ student: stu, job });
    assert.deepEqual(m.matchedSkills, ["React", "Node.js"]);
    assert.deepEqual(m.missingSkills, ["MySQL", "REST API"]);
    assert.ok(m.score > 0 && m.score <= 100);
    assert.equal(m.breakdown.skills.score, 50);
    assert.ok(m.reasons.length >= 3);
  });
  test("more matching skills => higher score", () => {
    const a = computeMatch({ student: stu, job }).score;
    const b = computeMatch({
      student: { ...stu, skills: ["React", "Node.js", "MySQL", "REST API"] },
      job,
    }).score;
    assert.ok(b > a);
  });
  test("hard eligibility is reported separately from the similarity score", () => {
    const low = computeMatch({ student: { ...stu, cgpa: 6 }, job });
    assert.equal(low.eligible, false);
    assert.equal(low.eligibility.find((e) => e.key === "cgpa")!.ok, false);
    assert.ok(low.score > 0, "score still computed");
    assert.equal(computeMatch({ student: { ...stu, graduationYear: 2025 }, job }).eligible, false);
    assert.equal(computeMatch({ student: { ...stu, degree: "MBA" }, job }).eligible, false);
    assert.equal(
      computeMatch({ student: stu, job: { ...job, deadline: "2000-01-01" } }).eligible,
      false,
    );
    assert.equal(computeMatch({ student: stu, job }).eligible, true);
  });
  test("missing CGPA fails a CGPA requirement (never assumed)", () => {
    assert.equal(computeMatch({ student: { ...stu, cgpa: null }, job }).eligible, false);
  });
  test("job without recognisable skills still produces a score", () => {
    const m = computeMatch({
      student: stu,
      job: { ...job, requiredSkills: [], description: "general office work" },
    });
    assert.equal(m.breakdown.skills.score, null);
    assert.ok(m.score >= 0);
  });
});

describe("matching through the API", () => {
  test("job list returns match info and can be sorted by match", async () => {
    const t = await login("aarav@demo.edu");
    const r = await api.get("/api/jobs?sort=match", t);
    assert.equal(r.status, 200);
    const scores = r.body.data.jobs.map((j) => j.match.score);
    assert.deepEqual(
      [...scores].sort((a, b) => b - a),
      scores,
    );
    const top = r.body.data.jobs[0];
    assert.match(top.title, /Full Stack|Web|Java/);
    assert.ok(Array.isArray(top.match.matchedSkills));
  });
  test("filters: type, search, eligibleOnly", async () => {
    const t = await login("aarav@demo.edu");
    const i = (await api.get("/api/jobs?type=internship", t)).body.data.jobs;
    assert.ok(i.length > 0 && i.every((j) => j.jobType === "internship"));
    assert.ok(
      (await api.get("/api/jobs?q=Data%20Analyst", t)).body.data.jobs.every((j) =>
        /analy/i.test(j.title + j.description),
      ),
    );
    const el = (await api.get("/api/jobs?eligibleOnly=true", t)).body.data.jobs;
    assert.ok(el.every((j) => j.match.eligible));
  });
  test("closed / expired jobs are not listed to students", async () => {
    const t = await login("aarav@demo.edu");
    assert.ok(
      !(await api.get("/api/jobs", t)).body.data.jobs.some(
        (j) => j.title === "Web Developer Intern",
      ),
    );
  });
});
