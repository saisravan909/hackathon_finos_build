import assert from "node:assert/strict";
import test from "node:test";
import {
  canEditSubmission,
  canSubmitSubmission,
  containsSecretPattern,
  isDeadlinePassed,
  isGitHubIssueOrPullUrl,
  normalizeRepositoryUrl,
  parseGitHubRepositoryUrl,
  submissionStateAfterValidation,
} from "./submission-rules.ts";

test("deadline boundaries are inclusive and lock normal edits", () => {
  const deadline = new Date("2026-09-01T17:00:00.000Z");
  assert.equal(isDeadlinePassed(deadline, new Date("2026-09-01T16:59:59.999Z")), false);
  assert.equal(isDeadlinePassed(deadline, deadline), true);
  assert.equal(canEditSubmission({ status: "DRAFT", deadlineAt: deadline, unlockedUntil: null, lockAtDeadline: true, now: deadline }), false);
  assert.equal(canEditSubmission({ status: "DRAFT", deadlineAt: deadline, unlockedUntil: new Date("2026-09-01T18:00:00.000Z"), lockAtDeadline: true, now: deadline }), true);
});

test("deadline policy uses the configured instant regardless of display timezone", () => {
  const easternDeadline = new Date("2026-11-01T06:00:00.000Z");
  assert.equal(isDeadlinePassed(easternDeadline, new Date("2026-11-01T05:59:59.999Z")), false);
  assert.equal(isDeadlinePassed(easternDeadline, new Date("2026-11-01T06:00:00.000Z")), true);
});

test("submission cannot be sent without a completed validation run", () => {
  const base = { status: "VALID" as const, deadlineAt: null, unlockedUntil: null, lockAtDeadline: true, allowLateSubmissions: false };
  assert.equal(canSubmitSubmission({ ...base, hasValidationFailures: true }), false);
  assert.equal(canSubmitSubmission({ ...base, hasValidationFailures: false }), true);
  const lateBase = { ...base, status: "LATE" as const, deadlineAt: new Date("2026-09-01T17:00:00.000Z") };
  assert.equal(canSubmitSubmission({ ...lateBase, hasValidationFailures: false }), false);
  assert.equal(canSubmitSubmission({ ...lateBase, hasValidationFailures: false, allowLateSubmissions: true }), true);
});

test("accepted late submissions enter the judging pipeline as submitted", () => {
  const late = { status: "LATE" as const, deadlineAt: new Date("2026-09-01T17:00:00.000Z"), unlockedUntil: null, lockAtDeadline: true };
  assert.equal(canSubmitSubmission({ ...late, hasValidationFailures: false, allowLateSubmissions: true, now: new Date("2026-09-01T18:00:00.000Z") }), true);
});

test("validation state preserves late status after the deadline", () => {
  const deadline = new Date("2026-09-01T17:00:00.000Z");
  assert.equal(submissionStateAfterValidation(false, deadline, new Date("2026-09-01T17:00:00.000Z")), "LATE");
  assert.equal(submissionStateAfterValidation(true, new Date("2026-09-01T16:00:00.000Z"), new Date("2026-09-01T17:00:00.000Z")), "INVALID");
  assert.equal(submissionStateAfterValidation(false, deadline, new Date("2026-09-01T16:00:00.000Z")), "VALID");
});

test("repository normalization makes duplicate checks case and slash insensitive", () => {
  assert.equal(normalizeRepositoryUrl(" HTTPS://GitHub.com/FINOS/Build-Lab/// "), "https://github.com/finos/build-lab");
  assert.deepEqual(parseGitHubRepositoryUrl("https://github.com/finos/build-lab.git"), { owner: "finos", repo: "build-lab" });
  assert.equal(parseGitHubRepositoryUrl("http://github.com/finos/build-lab"), null);
  assert.equal(parseGitHubRepositoryUrl("https://github.com/finos"), null);
});

test("issue and pull request URLs are restricted to GitHub issue paths", () => {
  assert.equal(isGitHubIssueOrPullUrl("https://github.com/finos/project/issues/42"), true);
  assert.equal(isGitHubIssueOrPullUrl("https://github.com/finos/project/pull/42"), true);
  assert.equal(isGitHubIssueOrPullUrl("https://example.com/issue/42"), false);
  assert.equal(isGitHubIssueOrPullUrl("https://github.com/finos/project/issues/latest"), false);
  assert.equal(isGitHubIssueOrPullUrl(null), true);
});

test("secret detection is advisory and only identifies obvious patterns", () => {
  assert.equal(containsSecretPattern("We used an API key supplied by the test harness."), true);
  assert.equal(containsSecretPattern("No credentials are included; all data is synthetic."), true);
  assert.equal(containsSecretPattern("A public event-driven workflow with documented trade-offs."), false);
});