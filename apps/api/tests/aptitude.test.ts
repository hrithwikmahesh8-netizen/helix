import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login } from "./helpers.js";

let hr, student, other;
before(async () => {
  await setup();
  [hr, student, other] = await Promise.all([
    login("hr.nova@demo.edu"),
    login("aarav@demo.edu"),
    login("rohan@demo.edu"),
  ]);
});
after(teardown);

const questions = [
  {
    id: "q1",
    category: "Quantitative",
    text: "What is 2+2?",
    options: ["3", "4", "5"],
    answer: "4",
  },
  {
    id: "q2",
    category: "Logical",
    text: "Pick the odd one",
    options: ["2", "4", "5"],
    answer: "5",
    explanation: "5 is odd",
  },
];

describe("aptitude tests", () => {
  let testId;

  test("HR can create a test", async () => {
    const r = await api.post("/api/aptitude-tests", hr, {
      title: "Screening Test",
      durationMin: 10,
      questions,
    });
    assert.equal(r.status, 201);
    testId = r.body.data.test.id;
    assert.equal(r.body.data.test.questions.length, 2);
    assert.equal(r.body.data.test.open, true);
  });

  test("student sees open tests", async () => {
    const r = await api.get("/api/aptitude-tests", student);
    assert.equal(r.status, 200);
    const t = r.body.data.tests.find((x) => x.id === testId);
    assert.ok(t);
    assert.equal(t.title, "Screening Test");
  });

  test("student can fetch a test", async () => {
    const r = await api.get(`/api/aptitude-tests/${testId}`, student);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.test.id, testId);
    assert.ok(r.body.data.test.questions.every((q: any) => q.answer === undefined));
  });

  test("student submits an attempt with answers and is scored", async () => {
    const r = await api.post(`/api/aptitude-tests/${testId}/attempts`, student, {
      answers: { q1: "4", q2: "5" },
      secondsUsed: 30,
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.attempt.correct, 2);
    assert.equal(r.body.data.attempt.total, 2);
    assert.equal(r.body.data.attempt.percent, 100);
  });

  test("duplicate attempt is rejected", async () => {
    const r = await api.post(`/api/aptitude-tests/${testId}/attempts`, student, {
      answers: { q1: "4", q2: "5" },
      secondsUsed: 10,
    });
    assert.equal(r.status, 409);
  });

  test("HR can list attempts", async () => {
    const r = await api.get(`/api/aptitude-tests/${testId}/attempts`, hr);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.attempts.length, 1);
    assert.equal(r.body.data.attempts[0].percent, 100);
  });

  test("student sees own attempts", async () => {
    const r = await api.get("/api/aptitude-tests/attempts/mine", student);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.attempts.length, 1);
  });

  test("another student gets no attempts for the test", async () => {
    const r = await api.get(`/api/aptitude-tests/${testId}/attempts`, other);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.attempts.length, 0);
  });

  test("HR can toggle test open/closed", async () => {
    const r = await api.patch(`/api/aptitude-tests/${testId}`, hr, { open: false });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.test.open, false);
    // closed test not visible to students
    const list = await api.get("/api/aptitude-tests", student);
    assert.ok(!list.body.data.tests.some((x) => x.id === testId));
  });

  test("student cannot create a test", async () => {
    const r = await api.post("/api/aptitude-tests", student, {
      title: "Nope",
      durationMin: 10,
      questions,
    });
    assert.equal(r.status, 403);
  });
});
