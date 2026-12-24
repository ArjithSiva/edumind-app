import { describe, it, expect } from "vitest";
import { dueTasks } from "./notify.js";
import { savedQuestions } from "../routes/quiz.js";

describe("dueTasks", () => {
  const now = new Date("2026-12-24T01:00:00Z"); // 06:30 on the 24th in India
  const tasks = [
    { title: "overdue", scheduledFor: "2026-12-22T06:00:00Z" },
    { title: "tonight", scheduledFor: "2026-12-24T17:00:00Z" },
    { title: "tomorrow", scheduledFor: "2026-12-24T19:00:00Z" }, // 00:30 on the 25th in India
    { title: "done", scheduledFor: "2026-12-22T06:00:00Z", completed: true },
  ];

  it("uses the learner's local day", () => {
    expect(dueTasks(tasks, "Asia/Kolkata", now).map((t) => t.title)).toEqual(["overdue", "tonight"]);
  });
});

describe("savedQuestions", () => {
  const quizzes = [{ _id: "q1", topic: "Joins", bookmarkedIndices: [0], questions: [{ q: "Pick", options: ["a", "b"], answerIndex: 1 }] }];

  it("hides answers until the quiz has been submitted", () => {
    expect(savedQuestions(quizzes, new Set())).toEqual([]);
    expect(savedQuestions(quizzes, new Set(["q1"]))[0].answer).toBe("b");
  });
});
