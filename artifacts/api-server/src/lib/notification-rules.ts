export const notificationTypes = [
  "REGISTRATION_SUBMITTED",
  "REGISTRATION_APPROVED",
  "REGISTRATION_WAITLISTED",
  "REGISTRATION_REJECTED",
  "TEAM_JOIN_REQUEST",
  "TEAM_JOIN_ACCEPTED",
  "CHALLENGE_PROPOSAL_SUBMITTED",
  "CHALLENGE_NEEDS_CHANGES",
  "CHALLENGE_APPROVED",
  "MENTOR_ASSIGNED",
  "MENTOR_REQUEST_UPDATED",
  "SUBMISSION_RECEIVED",
  "SUBMISSION_VALIDATION_ISSUE",
  "JUDGE_ASSIGNMENT",
  "JUDGING_REMINDER",
  "RESULTS_PUBLISHED",
  "CONTRIBUTION_CHECKPOINT",
  "SCHEDULE_UPDATED",
  "ANNOUNCEMENT_PUBLISHED",
] as const;

export type NotificationType = (typeof notificationTypes)[number];

const shippedNotificationActionRoutes = [
  /^\/dashboard$/,
  /^\/teams$/,
  /^\/challenges$/,
  /^\/propose-challenge$/,
  /^\/mentor-help$/,
  /^\/mentor-dashboard$/,
  /^\/schedule$/,
  /^\/projects(?:\/[^/]+)?$/,
  /^\/judge$/,
  /^\/admin$/,
];

export function validateNotificationActionUrl(value: string | null | undefined): string | null {
  if (value == null || value === "") return null;
  if (value.length > 500 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error("Notification action URL is invalid");
  }
  if (!value.startsWith("/") || value.startsWith("//")) {
    throw new Error("Notification action URL must be an internal path");
  }
  const parsed = new URL(value, "https://notification.invalid");
  if (parsed.origin !== "https://notification.invalid") {
    throw new Error("Notification action URL must be an internal path");
  }
  if (!shippedNotificationActionRoutes.some((route) => route.test(parsed.pathname))) {
    throw new Error("Notification action URL must resolve to a shipped route");
  }
  return value;
}

export function boundedNotificationPage(limit: unknown, offset: unknown): {
  limit: number;
  offset: number;
} {
  const parsedLimit = typeof limit === "string" ? Number(limit) : 20;
  const parsedOffset = typeof offset === "string" ? Number(offset) : 0;
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
    throw new Error("Notification limit must be an integer between 1 and 50");
  }
  if (!Number.isInteger(parsedOffset) || parsedOffset < 0 || parsedOffset > 10_000) {
    throw new Error("Notification offset must be a non-negative integer");
  }
  return { limit: parsedLimit, offset: parsedOffset };
}