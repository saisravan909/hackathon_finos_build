import assert from "node:assert/strict";
import test from "node:test";
import { analyticsEvents } from "./analytics.ts";

test("analytics allowlist contains only non-sensitive product outcomes", () => {
  assert.deepEqual(analyticsEvents, [
    "challenge_view",
    "registration_started",
    "registration_completed",
    "team_created",
    "team_joined",
    "mentor_requested",
    "submission_started",
    "submission_completed",
  ]);
  assert.equal(analyticsEvents.some((event) => /email|name|score|notes|content|token/i.test(event)), false);
});