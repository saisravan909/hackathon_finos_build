import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateReadinessScore,
  canPublishProposal,
  evaluateTeamJoin,
  nextCaptainAfterLeave,
} from "./collaboration-rules.ts";

test("readiness rubric stays bounded and totals to 100", () => {
  const scores = Object.fromEntries(Object.keys({
    financialProblem: 15,
    finosAlignment: 20,
    openSourceValue: 15,
    feasibility: 15,
    dataAvailability: 10,
    reproducibility: 10,
    support: 10,
    securityLegal: 5,
  }).map((key) => [key, ({
    financialProblem: 15, finosAlignment: 20, openSourceValue: 15, feasibility: 15,
    dataAvailability: 10, reproducibility: 10, support: 10, securityLegal: 5,
  } as Record<string, number>)[key]]));
  assert.equal(calculateReadinessScore(scores), 100);
  assert.throws(() => calculateReadinessScore({ ...scores, securityLegal: 6 }), RangeError);
});

test("team capacity and duplicate membership are rejected before a join is accepted", async () => {
  const attempts = await Promise.all(
    Array.from({ length: 12 }, (_, index) => Promise.resolve(evaluateTeamJoin({
      status: "OPEN",
      memberCount: index < 5 ? index : 5,
      maximumMembers: 5,
      hasActiveMembership: index === 0,
      hasPendingRequest: false,
    }))),
  );
  assert.deepEqual(attempts.slice(0, 5), ["REJECT", "JOIN", "JOIN", "JOIN", "JOIN"]);
  assert.ok(attempts.slice(5).every((decision) => decision === "REJECT"));
});

test("request-only teams reject duplicate pending requests", () => {
  assert.equal(evaluateTeamJoin({ status: "REQUEST_ONLY", memberCount: 1, maximumMembers: 5, hasActiveMembership: false, hasPendingRequest: false }), "REQUEST");
  assert.equal(evaluateTeamJoin({ status: "REQUEST_ONLY", memberCount: 1, maximumMembers: 5, hasActiveMembership: false, hasPendingRequest: true }), "REJECT");
});

test("captain transfer on leave selects the earliest remaining member", () => {
  const now = new Date("2026-08-29T12:00:00Z");
  assert.equal(nextCaptainAfterLeave([
    { userId: "captain", joinedAt: now },
    { userId: "later", joinedAt: new Date(now.getTime() + 2_000) },
    { userId: "first", joinedAt: new Date(now.getTime() + 1_000) },
  ], "captain"), "first");
  assert.equal(nextCaptainAfterLeave([{ userId: "captain", joinedAt: now }], "captain"), null);
});

test("a score alone never publishes a proposal", () => {
  assert.equal(canPublishProposal("APPROVED", true), true);
  assert.equal(canPublishProposal("APPROVED", false), false);
  assert.equal(canPublishProposal("SUBMITTED", true), false);
});