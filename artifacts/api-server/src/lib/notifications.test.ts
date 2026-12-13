import assert from "node:assert/strict";
import test from "node:test";
import { boundedNotificationPage, notificationTypes, validateNotificationActionUrl } from "./notification-rules.ts";

test("notification action links are restricted to internal application paths", () => {
  assert.equal(validateNotificationActionUrl("/dashboard"), "/dashboard");
  assert.equal(validateNotificationActionUrl("/projects/project-1?tab=results"), "/projects/project-1?tab=results");
  assert.equal(validateNotificationActionUrl("/teams"), "/teams");
  assert.equal(validateNotificationActionUrl(null), null);
  assert.throws(() => validateNotificationActionUrl("https://example.com/phishing"), /internal path/);
  assert.throws(() => validateNotificationActionUrl("//example.com/phishing"), /internal path/);
  assert.throws(() => validateNotificationActionUrl("javascript:alert(1)"), /internal path/);
  assert.throws(() => validateNotificationActionUrl("/teams/team-1"), /shipped route/);
  assert.throws(() => validateNotificationActionUrl("/missing"), /shipped route/);
  assert.throws(() => validateNotificationActionUrl("/dashboard\nLocation: https://example.com"), /invalid/);
});

test("notification contract excludes the unsupported invitation state", () => {
  assert.equal(notificationTypes.includes("TEAM_INVITATION" as never), false);
  assert.ok(notificationTypes.includes("CHALLENGE_PROPOSAL_SUBMITTED"));
  assert.ok(notificationTypes.includes("JUDGING_REMINDER"));
  assert.ok(notificationTypes.includes("MENTOR_REQUEST_UPDATED"));
});

test("notification pagination is bounded and rejects attacker-controlled values", () => {
  assert.deepEqual(boundedNotificationPage(undefined, undefined), { limit: 20, offset: 0 });
  assert.deepEqual(boundedNotificationPage("50", "10"), { limit: 50, offset: 10 });
  assert.throws(() => boundedNotificationPage("0", "0"), /between 1 and 50/);
  assert.throws(() => boundedNotificationPage("51", "0"), /between 1 and 50/);
  assert.throws(() => boundedNotificationPage("20", "-1"), /non-negative/);
  assert.throws(() => boundedNotificationPage("20", "10001"), /non-negative/);
});