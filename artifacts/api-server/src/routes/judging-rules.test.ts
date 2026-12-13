import assert from "node:assert/strict";
import test from "node:test";
import {
  generateAssignmentSuggestions,
  hasConflict,
  isConflictOverrideAuthorized,
  median,
  RUBRIC_TOTAL,
  scoreAnalytics,
  totalScore,
  validateCriteria,
  winnerChecklistComplete,
} from "./judging-rules.ts";

const completeCriteria = [
  { criterionKey: "technical-execution", score: 20 },
  { criterionKey: "open-source-contribution-value", score: 20 },
  { criterionKey: "financial-services-relevance", score: 15 },
  { criterionKey: "reusability-interoperability", score: 15 },
  { criterionKey: "governance-security-resilience", score: 10 },
  { criterionKey: "originality", score: 10 },
  { criterionKey: "reproducibility-documentation", score: 5 },
  { criterionKey: "demo-clarity", score: 5 },
];

const judge = {
  id: "judge-1",
  organization: "Northstar Bank",
  expertise: ["TypeScript", "Payments"],
  tracks: ["payments"],
  conflictOrganizations: [],
  conflictTeamsProjects: [],
  ownTeamIds: [],
  declared: true,
  active: true,
};

const project = {
  id: "submission-1",
  title: "Open payments router",
  repositoryUrl: "https://github.com/example/router",
  teamId: "team-1",
  teamName: "Router Team",
  trackName: "Payments",
  trackSlug: "payments",
  technologies: ["TypeScript"],
  teamOrganizations: ["Community Cooperative"],
};

test("the eight rubric criteria total exactly 100 points", () => {
  assert.equal(RUBRIC_TOTAL, 100);
  assert.equal(totalScore(completeCriteria), 100);
  assert.deepEqual(validateCriteria(completeCriteria, "Clear, reproducible implementation."), []);
});

test("score validation preserves entered values and rejects missing, duplicate, or out-of-range criteria", () => {
  assert.match(validateCriteria(completeCriteria.slice(0, 7), "Comments").join(" "), /Every rubric criterion is required/);
  assert.match(validateCriteria([...completeCriteria.slice(0, 7), { criterionKey: "demo-clarity", score: 6 }], "Comments").join(" "), /Demo clarity must be an integer from 0 to 5/);
  assert.match(validateCriteria([...completeCriteria, completeCriteria[0]], "Comments").join(" "), /Duplicate rubric criterion/);
  assert.match(validateCriteria(completeCriteria, "  ").join(" "), /Overall judge comments are required/);
});

test("conflict matching excludes declared conflicts, own teams, and undeclared judges", () => {
  assert.deepEqual(hasConflict(judge, project), { conflict: false });
  assert.equal(hasConflict({ ...judge, conflictOrganizations: ["Community Cooperative"] }, project).conflict, true);
  assert.equal(hasConflict({ ...judge, ownTeamIds: ["team-1"] }, project).conflict, true);
  assert.equal(hasConflict({ ...judge, declared: false }, project).conflict, true);
});

test("conflict checks cover employer, team, project, and self-reported conflicts", () => {
  assert.match(hasConflict({ ...judge, organization: "Community Cooperative" }, project).reason ?? "", /organization/);
  assert.match(hasConflict({ ...judge, conflictTeamsProjects: ["Router Team"] }, project).reason ?? "", /team or project/);
  assert.match(hasConflict({ ...judge, conflictTeamsProjects: ["router"] }, project).reason ?? "", /team or project/);
  assert.match(hasConflict({ ...judge, declared: false }, project).reason ?? "", /declaration/);
  assert.equal(isConflictOverrideAuthorized(["ORGANIZER"], true, "Documented conflict override"), true);
  assert.equal(isConflictOverrideAuthorized(["JUDGE"], true, "Documented conflict override"), false);
  assert.equal(isConflictOverrideAuthorized(["ADMIN"], true, "short"), false);
  assert.equal(isConflictOverrideAuthorized(["ADMIN"], false, "Documented conflict override"), false);
});

test("assignment generation targets three judges, prefers matches, and balances workload", () => {
  const judges = [
    judge,
    { ...judge, id: "judge-2", expertise: ["Python"], tracks: ["identity"] },
    { ...judge, id: "judge-3", expertise: ["TypeScript"], tracks: ["payments"] },
    { ...judge, id: "judge-4", ownTeamIds: ["team-1"] },
  ];
  const generated = generateAssignmentSuggestions([project, { ...project, id: "submission-2", teamId: "team-2" }], judges, 3);
  assert.equal(generated.suggestions.length, 6);
  assert.equal(generated.excluded.some((item) => item.judgeId === "judge-4"), true);
  assert.equal(generated.coverage.every((item) => item.assigned === 3), true);
  assert.equal(generated.workload.find((item) => item.judgeId === "judge-4")?.assignments, 1);
  assert.equal(generated.workload.reduce((total, item) => total + item.assignments, 0), 6);
  assert.equal(generated.suggestions[0].judgeId, "judge-1");
});

test("assignment generation never emits a duplicate judge/project pair", () => {
  const generated = generateAssignmentSuggestions([project, project], [judge], 1);
  assert.equal(generated.suggestions.length, 1);
  assert.deepEqual(generated.suggestions.map(({ projectId, judgeId }) => `${projectId}:${judgeId}`), ["submission-1:judge-1"]);
});

test("analytics reports median, standard deviation, variance, and flags without changing scores", () => {
  assert.equal(median([10, 30, 20]), 20);
  const analytics = scoreAnalytics([20, 40, 100], 30);
  assert.equal(analytics.mean, 160 / 3);
  assert.equal(analytics.median, 40);
  assert.equal(analytics.judgeVariance, (Math.pow(20 - 160 / 3, 2) + Math.pow(40 - 160 / 3, 2) + Math.pow(100 - 160 / 3, 2)) / 3);
  assert.deepEqual(analytics.outlierFlags, [0, 2]);
});

test("winner state is gated on every organizer checklist item", () => {
  const complete = {
    submissionValid: true,
    repositoryAccessible: true,
    eligibilityChecked: true,
    conflictsResolved: true,
    scoringComplete: true,
    manualReviewComplete: true,
  };
  assert.equal(winnerChecklistComplete(complete), true);
  assert.equal(winnerChecklistComplete({ ...complete, conflictsResolved: false }), false);
});