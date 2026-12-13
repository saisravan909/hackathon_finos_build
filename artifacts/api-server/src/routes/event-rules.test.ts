import test from "node:test";
import assert from "node:assert/strict";
import {
  eventOperationError,
  effectiveEventAvailability,
  announcementWindowError,
  CONTRIBUTION_CHECKPOINT_PERIODS,
  CONTRIBUTION_DISPOSITIONS,
  CONTRIBUTION_STATUSES,
  isEmergencyOverrideAuthorized,
  isAllowedAnnouncementStatusTransition,
  isAllowedContributionStatusTransition,
  isAllowedEventStateTransition,
  isAllowedScheduleStatusTransition,
  isPubliclyEligibleSubmissionStatus,
  isValidContributionCheckpointPeriod,
  isValidContributionDisposition,
  isValidTimeZone,
  isAnnouncementVisible,
  isChallengeProposalLifecycleState,
  isAllowedRegistrationStatusTransition,
  isRegistrationLifecycleState,
  isSubmissionLifecycleState,
  isTeamLifecycleState,
  publicHomeMode,
  publicResultStatus,
  registrationTransitionError,
  requiresRegistrationDecisionReason,
  scheduleTimingError,
  transitionError,
  eventAvailabilityError,
} from "./event-rules.ts";

test("event lifecycle transitions and mutation gates are explicit", () => {
  assert.equal(isAllowedEventStateTransition("REGISTRATION", "TEAM_FORMATION"), true);
  assert.equal(isAllowedEventStateTransition("REGISTRATION", "JUDGING"), false);
  assert.equal(isAllowedEventStateTransition("ARCHIVED", "RESULTS"), false);
  assert.equal(isRegistrationLifecycleState("PRE_EVENT"), true);
  assert.equal(isTeamLifecycleState("JUDGING"), false);
  assert.equal(isChallengeProposalLifecycleState("CFP"), true);
  assert.equal(isSubmissionLifecycleState("SUBMISSION"), true);
  assert.equal(isSubmissionLifecycleState("RESULTS"), false);
});

test("event availability cannot be enabled outside its lifecycle phase", () => {
  assert.equal(eventAvailabilityError("CFP", { registrationOpen: false, cfpOpen: true }), null);
  assert.equal(eventAvailabilityError("REGISTRATION", { registrationOpen: true, cfpOpen: true }), null);
  assert.equal(eventAvailabilityError("PRE_EVENT", { registrationOpen: false, cfpOpen: false }), null);
  assert.match(eventAvailabilityError("DRAFT", { registrationOpen: true, cfpOpen: false }) ?? "", /Registration/);
  assert.match(eventAvailabilityError("LIVE", { registrationOpen: false, cfpOpen: true }) ?? "", /Call for proposals/);
  assert.equal(effectiveEventAvailability("LIVE", { registrationOpen: true, cfpOpen: true }).registrationOpen, false);
  assert.equal(effectiveEventAvailability("LIVE", { registrationOpen: true, cfpOpen: true }).cfpOpen, false);
});

test("the complete lifecycle is sequential and rejects arbitrary jumps", () => {
  const lifecycle = [
    "DRAFT", "CFP", "REGISTRATION", "TEAM_FORMATION", "PRE_EVENT",
    "LIVE", "SUBMISSION", "JUDGING", "RESULTS", "CONTRIBUTION", "ARCHIVED",
  ];
  for (let index = 0; index < lifecycle.length - 1; index += 1) {
    assert.equal(isAllowedEventStateTransition(lifecycle[index], lifecycle[index + 1]), true);
  }
  assert.equal(isAllowedEventStateTransition("DRAFT", "RESULTS"), false);
  assert.equal(isAllowedEventStateTransition("REGISTRATION", "JUDGING"), false);
  assert.equal(isAllowedEventStateTransition("ARCHIVED", "LIVE"), false);
});

test("only an ADMIN can use a reasoned emergency state override", () => {
  assert.match(transitionError("DRAFT", "RESULTS") ?? "", /Invalid/);
  assert.match(transitionError("DRAFT", "RESULTS", { role: "ORGANIZER", emergencyOverride: true, reason: "long enough reason" }) ?? "", /Invalid/);
  assert.equal(transitionError("DRAFT", "RESULTS", { role: "ADMIN", emergencyOverride: true, reason: "Documented emergency override" }), null);
  assert.equal(isEmergencyOverrideAuthorized("ADMIN", "Documented emergency override"), true);
  assert.equal(isEmergencyOverrideAuthorized("ADMIN", "short"), false);
});

test("state-restricted operations fail closed outside their phase", () => {
  assert.equal(eventOperationError("REGISTRATION", "DRAFT") !== null, true);
  assert.equal(eventOperationError("CHALLENGE_PROPOSAL", "SUBMISSION") !== null, true);
  assert.equal(eventOperationError("TEAM_FORMATION", "JUDGING") !== null, true);
  assert.equal(eventOperationError("SUBMISSION", "RESULTS") !== null, true);
  assert.equal(eventOperationError("JUDGING", "RESULTS") !== null, true);
  assert.equal(eventOperationError("AWARD_PUBLICATION", "JUDGING") !== null, true);
  assert.equal(eventOperationError("CONTRIBUTION", "RESULTS") !== null, true);
  assert.equal(eventOperationError("AWARD_PUBLICATION", "RESULTS"), null);
});

test("home mode follows the event lifecycle without exposing judge-only states", () => {
  assert.equal(publicHomeMode("DRAFT"), "MARKETING");
  assert.equal(publicHomeMode("LIVE"), "LIVE");
  assert.equal(publicHomeMode("RESULTS"), "RESULTS");
  assert.equal(publicHomeMode("CONTRIBUTION"), "RESULTS");
});

test("public result status sanitizes non-finalist review states", () => {
  assert.equal(publicResultStatus("WINNER"), "WINNER");
  assert.equal(publicResultStatus("FINALIST"), "FINALIST");
  assert.equal(publicResultStatus("NOT_SELECTED"), "VALID");
  assert.equal(publicResultStatus(undefined), "VALID");
  for (const status of ["VALID", "SUBMITTED", "LOCKED"]) {
    assert.equal(isPubliclyEligibleSubmissionStatus(status), true);
  }
  for (const status of ["DRAFT", "INVALID", "WITHDRAWN", "LATE"]) {
    assert.equal(isPubliclyEligibleSubmissionStatus(status), false);
  }
});

test("announcement visibility honors publication, scheduling, and expiry", () => {
  const now = new Date("2026-08-29T12:00:00.000Z");
  const base = { status: "PUBLISHED", publishAt: new Date("2026-08-29T11:00:00.000Z"), expiresAt: null };
  assert.equal(isAnnouncementVisible(base, now), true);
  assert.equal(isAnnouncementVisible({ ...base, status: "DRAFT" }, now), false);
  assert.equal(isAnnouncementVisible({ ...base, publishAt: new Date("2026-08-29T13:00:00.000Z") }, now), false);
  assert.equal(isAnnouncementVisible({ ...base, expiresAt: now }, now), false);
});

test("schedule rules require ordered timestamps, IANA timezones, and terminal states", () => {
  const start = new Date("2026-08-29T12:00:00.000Z");
  const end = new Date("2026-08-29T13:00:00.000Z");
  assert.equal(isValidTimeZone("America/New_York"), true);
  assert.equal(isValidTimeZone("Not/An_IANA_Zone"), false);
  assert.equal(scheduleTimingError(start, end, "America/New_York"), null);
  assert.match(scheduleTimingError(start, start, "America/New_York") ?? "", /after/);
  assert.match(scheduleTimingError(start, end, "Not/An_IANA_Zone") ?? "", /IANA/);
  assert.equal(isAllowedScheduleStatusTransition("SCHEDULED", "MOVED"), true);
  assert.equal(isAllowedScheduleStatusTransition("CANCELLED", "SCHEDULED"), false);
  assert.equal(isAllowedScheduleStatusTransition("COMPLETE", "DELAYED"), false);
});

test("announcement rules preserve valid publication windows and terminal archive state", () => {
  const publishAt = new Date("2026-08-29T12:00:00.000Z");
  const expiresAt = new Date("2026-08-29T13:00:00.000Z");
  assert.equal(announcementWindowError(publishAt, expiresAt), null);
  assert.match(announcementWindowError(publishAt, publishAt) ?? "", /after/);
  assert.equal(isAllowedAnnouncementStatusTransition("DRAFT", "PUBLISHED"), true);
  assert.equal(isAllowedAnnouncementStatusTransition("PUBLISHED", "ARCHIVED"), true);
  assert.equal(isAllowedAnnouncementStatusTransition("ARCHIVED", "PUBLISHED"), false);
});

test("contribution policy includes every disposition, status, and checkpoint", () => {
  assert.deepEqual(CONTRIBUTION_DISPOSITIONS, [
    "PR_EXISTING_PROJECT", "ISSUE_EXISTING_PROJECT", "SPEC_CONTRIBUTION",
    "TECHNICAL_INCUBATION", "REFERENCE_IMPLEMENTATION", "DOCUMENTATION",
    "RESEARCH", "ARCHIVED",
  ]);
  assert.deepEqual(CONTRIBUTION_STATUSES, [
    "NOT_STARTED", "PLANNED", "IN_PROGRESS", "PR_OPEN", "UNDER_REVIEW",
    "MERGED", "COMPLETED", "ARCHIVED",
  ]);
  assert.deepEqual(CONTRIBUTION_CHECKPOINT_PERIODS, ["30_DAY", "60_DAY", "90_DAY"]);
  for (const disposition of CONTRIBUTION_DISPOSITIONS) assert.equal(isValidContributionDisposition(disposition), true);
  for (const period of CONTRIBUTION_CHECKPOINT_PERIODS) assert.equal(isValidContributionCheckpointPeriod(period), true);
  assert.equal(isAllowedContributionStatusTransition("ARCHIVED", "COMPLETED"), false);
  assert.equal(isAllowedContributionStatusTransition("COMPLETED", "ARCHIVED"), true);
});

test("registration lifecycle allows every intended edge and rejects invalid transitions", () => {
  const validEdges: Array<[string, string]> = [
    ["DRAFT", "SUBMITTED"],
    ["DRAFT", "CANCELLED"],
    ["SUBMITTED", "DRAFT"],
    ["SUBMITTED", "UNDER_REVIEW"],
    ["SUBMITTED", "CANCELLED"],
    ["UNDER_REVIEW", "SUBMITTED"],
    ["UNDER_REVIEW", "APPROVED"],
    ["UNDER_REVIEW", "WAITLISTED"],
    ["UNDER_REVIEW", "REJECTED"],
    ["UNDER_REVIEW", "CANCELLED"],
    ["APPROVED", "CHECKED_IN"],
    ["APPROVED", "CANCELLED"],
    ["WAITLISTED", "APPROVED"],
    ["WAITLISTED", "REJECTED"],
    ["WAITLISTED", "CANCELLED"],
  ];
  for (const [current, next] of validEdges) {
    assert.equal(isAllowedRegistrationStatusTransition(current, next), true, `${current} -> ${next}`);
    assert.equal(registrationTransitionError(current, next), null);
  }
  const invalidEdges: Array<[string, string]> = [
    ["DRAFT", "APPROVED"],
    ["SUBMITTED", "APPROVED"],
    ["APPROVED", "SUBMITTED"],
    ["REJECTED", "APPROVED"],
    ["CANCELLED", "DRAFT"],
    ["CHECKED_IN", "CANCELLED"],
    ["UNKNOWN", "DRAFT"],
  ];
  for (const [current, next] of invalidEdges) {
    assert.equal(isAllowedRegistrationStatusTransition(current, next), false, `${current} -> ${next}`);
    assert.match(registrationTransitionError(current, next) ?? "", /Invalid registration status transition/);
  }
  for (const status of ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "CHECKED_IN"]) {
    assert.equal(requiresRegistrationDecisionReason(status), false);
  }
  for (const status of ["WAITLISTED", "REJECTED", "CANCELLED"]) {
    assert.equal(requiresRegistrationDecisionReason(status), true);
  }
});