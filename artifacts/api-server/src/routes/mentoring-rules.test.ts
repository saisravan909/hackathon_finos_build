import assert from "node:assert/strict";
import test from "node:test";
import {
  assertMentorStatusTransition,
  canTransitionMentorRequest,
  isPublicResource,
  onboardingPercentage,
  publicMentorFields,
} from "./mentoring-rules.ts";

test("public mentor projection excludes private contact data", () => {
  const result = publicMentorFields({
    id: "mentor-1",
    name: "Ada",
    title: "Architect",
    organization: "Open Finance",
    bio: "Builds open infrastructure.",
    expertise: ["Architecture"],
    finosTechnologies: ["FDC3"],
    availableTimes: [{ label: "Tuesday", value: "14:00" }],
    participationMode: "REMOTE",
    profileImageUrl: null,
    contactVisibility: "PUBLIC",
  });
  assert.deepEqual(Object.keys(result).sort(), [
    "availableTimes", "bio", "contactVisibility", "expertise", "finosTechnologies",
    "id", "name", "organization", "participationMode", "profileImageUrl", "title",
  ]);
  assert.equal("email" in result, false);
});

test("mentor request transitions allow work to move forward but not reopen closed work", () => {
  assert.equal(canTransitionMentorRequest("OPEN", "ASSIGNED"), true);
  assert.equal(canTransitionMentorRequest("ASSIGNED", "IN_PROGRESS"), true);
  assert.equal(canTransitionMentorRequest("IN_PROGRESS", "RESOLVED"), true);
  assert.equal(canTransitionMentorRequest("RESOLVED", "OPEN"), false);
  assert.throws(() => assertMentorStatusTransition("CANCELLED", "IN_PROGRESS"));
});

test("resource publication requires both publication and non-archived state", () => {
  assert.equal(isPublicResource({ isPublished: true, archivedAt: null }), true);
  assert.equal(isPublicResource({ isPublished: false, archivedAt: null }), false);
  assert.equal(isPublicResource({ isPublished: true, archivedAt: new Date() }), false);
});

test("onboarding completion percentage is safe for empty checklists", () => {
  assert.equal(onboardingPercentage(0, 0), 0);
  assert.equal(onboardingPercentage(2, 3), 67);
});