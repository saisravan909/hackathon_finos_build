export type SubmissionState =
  | "DRAFT"
  | "READY"
  | "SUBMITTED"
  | "VALIDATING"
  | "VALID"
  | "INVALID"
  | "LATE"
  | "WITHDRAWN"
  | "LOCKED";

export type ValidationResult = "PASS" | "FAIL" | "WARN" | "SKIPPED";

export const editableSubmissionStates: SubmissionState[] = [
  "DRAFT",
  "READY",
  "VALID",
  "INVALID",
];

export function isDeadlinePassed(deadline: Date | null, now = new Date()) {
  return Boolean(deadline && now.getTime() >= deadline.getTime());
}

export function canEditSubmission({
  status,
  deadlineAt,
  unlockedUntil,
  lockAtDeadline,
  now = new Date(),
}: {
  status: SubmissionState;
  deadlineAt: Date | null;
  unlockedUntil: Date | null;
  lockAtDeadline: boolean;
  now?: Date;
}) {
  if (!editableSubmissionStates.includes(status)) return false;
  if (!lockAtDeadline || !isDeadlinePassed(deadlineAt, now)) return true;
  return Boolean(unlockedUntil && unlockedUntil.getTime() > now.getTime());
}

export function canSubmitSubmission({
  status,
  hasValidationFailures,
  deadlineAt,
  unlockedUntil,
  lockAtDeadline,
  allowLateSubmissions,
  now = new Date(),
}: {
  status: SubmissionState;
  hasValidationFailures: boolean;
  deadlineAt: Date | null;
  unlockedUntil: Date | null;
  lockAtDeadline: boolean;
  allowLateSubmissions: boolean;
  now?: Date;
}) {
  if (!["READY", "VALID", "LATE"].includes(status)) return false;
  if (hasValidationFailures) return false;
  if (status === "LATE" && !allowLateSubmissions && !(unlockedUntil && unlockedUntil.getTime() > now.getTime())) return false;
  const late = isDeadlinePassed(deadlineAt, now);
  if (late && !allowLateSubmissions && !(unlockedUntil && unlockedUntil.getTime() > now.getTime())) return false;
  return !late || allowLateSubmissions || Boolean(unlockedUntil && unlockedUntil.getTime() > now.getTime());
}

export function submissionStateAfterValidation(
  hasFailures: boolean,
  deadlineAt: Date | null,
  now = new Date(),
): SubmissionState {
  if (hasFailures) return "INVALID";
  return isDeadlinePassed(deadlineAt, now) ? "LATE" : "VALID";
}

export function normalizeRepositoryUrl(value: string) {
  return value.trim().replace(/\/+$/, "").toLowerCase();
}

export function parseGitHubRepositoryUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_.-]+$/.test(part))) return null;
    return { owner: parts[0], repo: parts[1].replace(/\.git$/, "") };
  } catch {
    return null;
  }
}

export function isValidHttpUrl(value: string | null | undefined) {
  if (!value?.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isGitHubIssueOrPullUrl(value: string | null | undefined) {
  if (!value?.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" &&
      url.hostname.toLowerCase() === "github.com" &&
      /^\/[^/]+\/[^/]+\/(issues|pull)\/\d+$/.test(url.pathname);
  } catch {
    return false;
  }
}

export function containsSecretPattern(value: string) {
  return /(api[_ -]?key|access[_ -]?token|secret|credential|password|private key|-----begin [^-]+ private key-----)/i.test(value);
}