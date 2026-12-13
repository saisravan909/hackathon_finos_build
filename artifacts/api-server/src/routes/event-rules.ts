export type PublicHomeMode = "MARKETING" | "LIVE" | "RESULTS";

export const EVENT_STATES = [
  "DRAFT",
  "CFP",
  "REGISTRATION",
  "TEAM_FORMATION",
  "PRE_EVENT",
  "LIVE",
  "SUBMISSION",
  "JUDGING",
  "RESULTS",
  "CONTRIBUTION",
  "ARCHIVED",
] as const;

export type EventState = (typeof EVENT_STATES)[number];

const allowedTransitions: Record<EventState, readonly EventState[]> = {
  DRAFT: ["CFP"],
  CFP: ["REGISTRATION", "DRAFT"],
  REGISTRATION: ["TEAM_FORMATION", "CFP"],
  TEAM_FORMATION: ["PRE_EVENT", "REGISTRATION"],
  PRE_EVENT: ["LIVE", "TEAM_FORMATION"],
  LIVE: ["SUBMISSION", "PRE_EVENT"],
  SUBMISSION: ["JUDGING", "LIVE"],
  JUDGING: ["RESULTS", "SUBMISSION"],
  RESULTS: ["CONTRIBUTION", "JUDGING"],
  CONTRIBUTION: ["ARCHIVED", "RESULTS"],
  ARCHIVED: [],
};

export type EventOperation =
  | "REGISTRATION"
  | "CHALLENGE_PROPOSAL"
  | "TEAM_FORMATION"
  | "SUBMISSION"
  | "JUDGING"
  | "JUDGING_SETUP"
  | "FINALIST_SELECTION"
  | "AWARD_DRAFT"
  | "AWARD_PUBLICATION"
  | "CONTRIBUTION"
  | "MENTORING";

export const REGISTRATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "WAITLISTED",
  "REJECTED",
  "CANCELLED",
  "CHECKED_IN",
] as const;

export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

const registrationTransitions: Record<RegistrationStatus, readonly RegistrationStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["DRAFT", "UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["SUBMITTED", "APPROVED", "WAITLISTED", "REJECTED", "CANCELLED"],
  APPROVED: ["CHECKED_IN", "CANCELLED"],
  WAITLISTED: ["APPROVED", "REJECTED", "CANCELLED"],
  REJECTED: [],
  CANCELLED: [],
  CHECKED_IN: [],
};

export function isAllowedRegistrationStatusTransition(current: string, next: string) {
  return current === next ||
    (REGISTRATION_STATUSES.includes(current as RegistrationStatus) &&
      REGISTRATION_STATUSES.includes(next as RegistrationStatus) &&
      registrationTransitions[current as RegistrationStatus].includes(next as RegistrationStatus));
}

export function registrationTransitionError(current: string, next: string) {
  return isAllowedRegistrationStatusTransition(current, next)
    ? null
    : `Invalid registration status transition from ${current} to ${next}`;
}

export function requiresRegistrationDecisionReason(status: string) {
  return ["WAITLISTED", "REJECTED", "CANCELLED"].includes(status);
}

export const SCHEDULE_STATUSES = [
  "SCHEDULED",
  "DELAYED",
  "MOVED",
  "CANCELLED",
  "COMPLETE",
] as const;

const scheduleTransitions: Record<(typeof SCHEDULE_STATUSES)[number], readonly string[]> = {
  SCHEDULED: ["DELAYED", "MOVED", "CANCELLED", "COMPLETE"],
  DELAYED: ["SCHEDULED", "MOVED", "CANCELLED", "COMPLETE"],
  MOVED: ["SCHEDULED", "DELAYED", "CANCELLED", "COMPLETE"],
  CANCELLED: [],
  COMPLETE: [],
};

export function isAllowedScheduleStatusTransition(current: string, next: string) {
  return current === next ||
    (SCHEDULE_STATUSES.includes(current as (typeof SCHEDULE_STATUSES)[number]) &&
      SCHEDULE_STATUSES.includes(next as (typeof SCHEDULE_STATUSES)[number]) &&
      scheduleTransitions[current as (typeof SCHEDULE_STATUSES)[number]].includes(next));
}

export function isValidTimeZone(timezone: string) {
  if (!timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

export function scheduleTimingError(startsAt: Date, endsAt: Date, timezone: string) {
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime())) {
    return "Schedule start and end must be valid timestamps";
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    return "Schedule end must be after schedule start";
  }
  if (!isValidTimeZone(timezone)) {
    return "Schedule timezone must be a valid IANA timezone";
  }
  return null;
}

export const ANNOUNCEMENT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;

const announcementTransitions: Record<(typeof ANNOUNCEMENT_STATUSES)[number], readonly string[]> = {
  DRAFT: ["PUBLISHED", "ARCHIVED"],
  PUBLISHED: ["DRAFT", "ARCHIVED"],
  ARCHIVED: [],
};

export function isAllowedAnnouncementStatusTransition(current: string, next: string) {
  return current === next ||
    (ANNOUNCEMENT_STATUSES.includes(current as (typeof ANNOUNCEMENT_STATUSES)[number]) &&
      ANNOUNCEMENT_STATUSES.includes(next as (typeof ANNOUNCEMENT_STATUSES)[number]) &&
      announcementTransitions[current as (typeof ANNOUNCEMENT_STATUSES)[number]].includes(next));
}

export function announcementWindowError(publishAt: Date, expiresAt: Date | null) {
  if (!Number.isFinite(publishAt.getTime())) return "Announcement publish time must be valid";
  if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= publishAt.getTime())) {
    return "Announcement expiry must be after publish time";
  }
  return null;
}

export const CONTRIBUTION_DISPOSITIONS = [
  "PR_EXISTING_PROJECT",
  "ISSUE_EXISTING_PROJECT",
  "SPEC_CONTRIBUTION",
  "TECHNICAL_INCUBATION",
  "REFERENCE_IMPLEMENTATION",
  "DOCUMENTATION",
  "RESEARCH",
  "ARCHIVED",
] as const;

export const CONTRIBUTION_STATUSES = [
  "NOT_STARTED",
  "PLANNED",
  "IN_PROGRESS",
  "PR_OPEN",
  "UNDER_REVIEW",
  "MERGED",
  "COMPLETED",
  "ARCHIVED",
] as const;

export const CONTRIBUTION_CHECKPOINT_PERIODS = ["30_DAY", "60_DAY", "90_DAY"] as const;

export function isValidContributionDisposition(value: string) {
  return CONTRIBUTION_DISPOSITIONS.includes(value as (typeof CONTRIBUTION_DISPOSITIONS)[number]);
}

export function isValidContributionCheckpointPeriod(value: string) {
  return CONTRIBUTION_CHECKPOINT_PERIODS.includes(value as (typeof CONTRIBUTION_CHECKPOINT_PERIODS)[number]);
}

const operationStates: Record<EventOperation, readonly EventState[]> = {
  REGISTRATION: ["REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"],
  CHALLENGE_PROPOSAL: ["CFP", "REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"],
  TEAM_FORMATION: ["REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"],
  SUBMISSION: ["LIVE", "SUBMISSION"],
  JUDGING: ["JUDGING"],
  JUDGING_SETUP: ["PRE_EVENT", "JUDGING"],
  FINALIST_SELECTION: ["JUDGING"],
  AWARD_DRAFT: ["JUDGING"],
  AWARD_PUBLICATION: ["RESULTS"],
  CONTRIBUTION: ["CONTRIBUTION"],
  MENTORING: ["PRE_EVENT", "LIVE", "SUBMISSION", "JUDGING"],
};

export function isAllowedEventStateTransition(current: string, next: string) {
  return current === next ||
    (EVENT_STATES.includes(current as EventState) &&
      EVENT_STATES.includes(next as EventState) &&
      allowedTransitions[current as EventState].includes(next as EventState));
}

export function eventOperationError(operation: EventOperation, state: string) {
  if (!EVENT_STATES.includes(state as EventState)) {
    return `Unknown event state: ${state}`;
  }
  return operationStates[operation].includes(state as EventState)
    ? null
    : `${operation.replaceAll("_", " ")} is not open for event phase ${state}`;
}

export function isEmergencyOverrideAuthorized(role: string | undefined, reason: string | undefined) {
  return role === "ADMIN" && typeof reason === "string" && reason.trim().length >= 10;
}

export function transitionError(
  current: string,
  next: string,
  options: { role?: string; emergencyOverride?: boolean; reason?: string } = {},
) {
  if (isAllowedEventStateTransition(current, next)) return null;
  if (
    options.emergencyOverride &&
    isEmergencyOverrideAuthorized(options.role, options.reason)
  ) {
    return null;
  }
  return `Invalid event state transition from ${current} to ${next}`;
}

const contributionTransitions: Record<string, readonly string[]> = {
  NOT_STARTED: ["PLANNED", "ARCHIVED"],
  PLANNED: ["IN_PROGRESS", "ARCHIVED"],
  IN_PROGRESS: ["PR_OPEN", "UNDER_REVIEW", "COMPLETED", "ARCHIVED"],
  PR_OPEN: ["UNDER_REVIEW", "ARCHIVED"],
  UNDER_REVIEW: ["MERGED", "IN_PROGRESS", "ARCHIVED"],
  MERGED: ["COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function isAllowedContributionStatusTransition(current: string, next: string) {
  return current === next || contributionTransitions[current]?.includes(next) === true;
}

export function isRegistrationLifecycleState(state: string) {
  return ["REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"].includes(state);
}

export function isTeamLifecycleState(state: string) {
  return ["REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"].includes(state);
}

export function isChallengeProposalLifecycleState(state: string) {
  return ["CFP", "REGISTRATION", "TEAM_FORMATION", "PRE_EVENT"].includes(state);
}

export function eventAvailabilityError(
  state: string,
  availability: { registrationOpen: boolean; cfpOpen: boolean },
) {
  if (!EVENT_STATES.includes(state as EventState)) {
    return `Unknown event state: ${state}`;
  }
  if (availability.registrationOpen && !isRegistrationLifecycleState(state)) {
    return `Registration cannot be open during event phase ${state}`;
  }
  if (availability.cfpOpen && !isChallengeProposalLifecycleState(state)) {
    return `Call for proposals cannot be open during event phase ${state}`;
  }
  return null;
}

export function effectiveEventAvailability(
  state: string,
  availability: { registrationOpen: boolean; cfpOpen: boolean },
) {
  return {
    registrationOpen: availability.registrationOpen && isRegistrationLifecycleState(state),
    cfpOpen: availability.cfpOpen && isChallengeProposalLifecycleState(state),
  };
}

export function isSubmissionLifecycleState(state: string) {
  return ["LIVE", "SUBMISSION"].includes(state);
}

export function publicHomeMode(state: string): PublicHomeMode {
  if (state === "LIVE") return "LIVE";
  if (["RESULTS", "CONTRIBUTION", "ARCHIVED"].includes(state)) return "RESULTS";
  return "MARKETING";
}

export function publicResultStatus(status: string | null | undefined) {
  return status === "WINNER" || status === "FINALIST" ? status : "VALID";
}

export const PUBLIC_RESULT_SUBMISSION_STATUSES = ["VALID", "SUBMITTED", "LOCKED"] as const;

export function isPubliclyEligibleSubmissionStatus(status: string) {
  return PUBLIC_RESULT_SUBMISSION_STATUSES.includes(status as (typeof PUBLIC_RESULT_SUBMISSION_STATUSES)[number]);
}

export function isAnnouncementVisible(
  announcement: { status: string; publishAt: Date; expiresAt: Date | null },
  now: Date,
) {
  return announcement.status === "PUBLISHED" &&
    announcement.publishAt.getTime() <= now.getTime() &&
    (announcement.expiresAt === null || announcement.expiresAt.getTime() > now.getTime());
}