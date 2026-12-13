import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  CreateAdminSubmissionExtensionBody,
  CreateAdminSubmissionExtensionResponse,
  GetAdminSubmissionDeadlineResponse,
  GetMySubmissionResponse,
  ListAdminSubmissionExtensionsResponse,
  ListAdminSubmissionsResponse,
  ListAdminValidationFailuresResponse,
  SaveMySubmissionBody,
  SaveMySubmissionResponse,
  SubmitMySubmissionResponse,
  UnlockAdminSubmissionBody,
  UnlockAdminSubmissionParams,
  UnlockAdminSubmissionResponse,
  UpdateAdminSubmissionDeadlineBody,
  UpdateAdminSubmissionDeadlineResponse,
  ValidateMySubmissionResponse,
  WithdrawMySubmissionResponse,
} from "@workspace/api-zod";
import {
  auditLogsTable,
  challengesTable,
  db,
  eventsTable,
  submissionDeadlineConfigTable,
  submissionExtensionsTable,
  submissionsTable,
  submissionValidationChecksTable,
  teamMembersTable,
  teamsTable,
  tracksTable,
  usersTable,
} from "@workspace/db";
import { getAuthenticatedRequest, requireAuth, requireRole } from "../middlewares/auth";
import { queueTeamEmail } from "../lib/email";
import { sanitizeAuditChanges } from "../lib/security";
import {
  canEditSubmission,
  canSubmitSubmission,
  containsSecretPattern,
  isGitHubIssueOrPullUrl,
  isValidHttpUrl,
  normalizeRepositoryUrl,
  parseGitHubRepositoryUrl,
  submissionStateAfterValidation,
} from "./submission-rules";
import { isSubmissionLifecycleState } from "./event-rules";
import { configuredEventId } from "../lib/event-context";
import { notifyTeamMembers } from "../lib/notifications";

const router: IRouter = Router();
const eventId = configuredEventId();
const unlockDurationMs = 24 * 60 * 60 * 1000;

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

async function writeAudit(actorUserId: string, action: string, entityType: string, entityId: string, changes: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({
    id: randomUUID(),
    eventId,
    action,
    entityType,
    entityId,
    actorUserId,
    changes: sanitizeAuditChanges(changes),
  });
}

function iso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

async function deadlineConfig() {
  const [[config], [event]] = await Promise.all([
    db.select().from(submissionDeadlineConfigTable).where(eq(submissionDeadlineConfigTable.eventId, eventId)).limit(1),
    db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
  ]);
  return config ?? {
    eventId,
    deadlineAt: event?.endsAt ?? null,
    timezone: event?.timezone ?? "America/New_York",
    lockAtDeadline: true,
    markIncompleteLate: true,
    allowLateSubmissions: false,
    updatedAt: new Date(),
  };
}

async function assertSubmissionLifecycle() {
  const [event] = await db
    .select({ state: eventsTable.state })
    .from(eventsTable)
    .where(eq(eventsTable.id, eventId))
    .limit(1);
  if (!event || !isSubmissionLifecycleState(event.state)) {
    throw new HttpError(409, "Submissions are not open for this event phase");
  }
}

async function effectiveDeadline(submissionId: string, base: Awaited<ReturnType<typeof deadlineConfig>>) {
  const extensions = await db
    .select({ newDeadlineAt: submissionExtensionsTable.newDeadlineAt })
    .from(submissionExtensionsTable)
    .where(and(eq(submissionExtensionsTable.eventId, base.eventId), eq(submissionExtensionsTable.submissionId, submissionId)))
    .orderBy(desc(submissionExtensionsTable.newDeadlineAt));
  const extension = extensions[0]?.newDeadlineAt ?? null;
  if (!base.deadlineAt) return extension;
  if (!extension) return base.deadlineAt;
  return extension.getTime() > base.deadlineAt.getTime() ? extension : base.deadlineAt;
}

async function activeTeamForUser(userId: string) {
  const [row] = await db
    .select({ membership: teamMembersTable, team: teamsTable })
    .from(teamMembersTable)
    .innerJoin(teamsTable, and(eq(teamsTable.id, teamMembersTable.teamId), eq(teamsTable.eventId, teamMembersTable.eventId)))
    .where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, userId), eq(teamMembersTable.active, true), eq(teamsTable.eventId, eventId)))
    .limit(1);
  return row;
}

async function checksForSubmission(submissionId: string) {
  const [submission] = await db.select({ id: submissionsTable.id }).from(submissionsTable)
    .where(and(eq(submissionsTable.id, submissionId), eq(submissionsTable.eventId, eventId))).limit(1);
  if (!submission) return [];
  return db.select().from(submissionValidationChecksTable)
    .where(eq(submissionValidationChecksTable.submissionId, submission.id))
    .orderBy(asc(submissionValidationChecksTable.checkKey));
}

async function syncDeadlineState() {
  const config = await deadlineConfig();
  const now = new Date();
  const pending = await db.select().from(submissionsTable).where(and(
    eq(submissionsTable.eventId, eventId),
    inArray(submissionsTable.status, ["DRAFT", "READY", "VALID", "INVALID", "SUBMITTED"]),
  ));
  for (const submission of pending) {
    const deadline = await effectiveDeadline(submission.id, config);
    if (!deadline || now.getTime() < deadline.getTime()) continue;
    if (submission.status === "SUBMITTED" && config.lockAtDeadline) {
      await db.update(submissionsTable).set({ status: "LOCKED", lockedAt: now, updatedAt: now }).where(and(eq(submissionsTable.id, submission.id), eq(submissionsTable.eventId, eventId)));
    } else if (config.markIncompleteLate && submission.status !== "SUBMITTED") {
      await db.update(submissionsTable).set({ status: "LATE", updatedAt: now }).where(and(eq(submissionsTable.id, submission.id), eq(submissionsTable.eventId, eventId)));
    }
  }
}

async function validateReferences(trackId: string | null | undefined, challengeId: string | null | undefined) {
  if (trackId) {
    const [track] = await db.select({ id: tracksTable.id }).from(tracksTable).where(and(eq(tracksTable.id, trackId), eq(tracksTable.eventId, eventId))).limit(1);
    if (!track) throw new HttpError(400, "Selected track was not found");
  }
  if (challengeId) {
    const [challenge] = await db.select({ id: challengesTable.id, trackId: challengesTable.trackId }).from(challengesTable).where(and(eq(challengesTable.id, challengeId), eq(challengesTable.eventId, eventId), eq(challengesTable.status, "PUBLISHED"))).limit(1);
    if (!challenge) throw new HttpError(400, "Selected challenge is not published or was not found");
    if (trackId && challenge.trackId !== trackId) throw new HttpError(400, "Selected challenge does not belong to the selected track");
  }
}

async function submissionRowForTeam(teamId: string) {
  const [submission] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.teamId, teamId), eq(submissionsTable.eventId, eventId), eq(submissionsTable.isPrimary, true))).limit(1);
  return submission;
}

async function responseFor(submission: typeof submissionsTable.$inferSelect, includeAdmin = false) {
  const config = await deadlineConfig();
  const [[team], checks, deadline] = await Promise.all([
    db.select().from(teamsTable).where(and(eq(teamsTable.id, submission.teamId), eq(teamsTable.eventId, submission.eventId))).limit(1),
    checksForSubmission(submission.id),
    effectiveDeadline(submission.id, config),
  ]);
  const now = new Date();
  const canEdit = canEditSubmission({
    status: submission.status,
    deadlineAt: deadline,
    unlockedUntil: submission.unlockedUntil,
    lockAtDeadline: config.lockAtDeadline,
    now,
  });
  const hasFailures = checks.some((check) => check.status === "FAIL");
  const response = {
    id: submission.id,
    eventId: submission.eventId,
    teamId: submission.teamId,
    teamName: team?.name ?? "Team",
    isPrimary: submission.isPrimary,
    status: submission.status,
    projectTitle: submission.projectTitle,
    trackId: submission.trackId,
    challengeId: submission.challengeId,
    problemStatement: submission.problemStatement,
    solutionSummary: submission.solutionSummary,
    technicalArchitecture: submission.technicalArchitecture,
    repositoryUrl: submission.repositoryUrl,
    demoUrl: submission.demoUrl,
    documentationUrl: submission.documentationUrl,
    technologies: submission.technologies,
    aiUsage: submission.aiUsage,
    preExistingComponents: submission.preExistingComponents,
    hackathonWork: submission.hackathonWork,
    securityPrivacyConsiderations: submission.securityPrivacyConsiderations,
    limitations: submission.limitations,
    contributionTarget: submission.contributionTarget,
    finosIssuePrUrl: submission.finosIssuePrUrl,
    thirtyDayMilestone: submission.thirtyDayMilestone,
    architectureDiagramUrl: submission.architectureDiagramUrl,
    screenshotUrls: submission.screenshotUrls,
    validationSummary: submission.validationSummary,
    validationChecks: checks.map((check) => ({
      id: check.id,
      checkKey: check.checkKey,
      status: check.status,
      message: check.message,
      details: check.details,
      checkedAt: check.checkedAt,
    })),
    deadlineAt: config.deadlineAt,
    effectiveDeadlineAt: deadline,
    deadlineTimezone: config.timezone,
    unlockedUntil: submission.unlockedUntil,
    submittedAt: submission.submittedAt,
    updatedAt: submission.updatedAt,
    canEdit,
    canSubmit: canSubmitSubmission({
      status: submission.status,
      hasValidationFailures: hasFailures,
      deadlineAt: deadline,
      unlockedUntil: submission.unlockedUntil,
      lockAtDeadline: config.lockAtDeadline,
      allowLateSubmissions: config.allowLateSubmissions,
      now,
    }),
    late: Boolean(deadline && now.getTime() >= deadline.getTime()),
  };
  if (!includeAdmin) return response;
  const members = await db.select({ user: usersTable }).from(teamMembersTable).innerJoin(usersTable, eq(usersTable.id, teamMembersTable.userId)).where(and(eq(teamMembersTable.eventId, submission.eventId), eq(teamMembersTable.teamId, submission.teamId), eq(teamMembersTable.active, true)));
  return { ...response, memberNames: members.map(({ user }) => user.displayName) };
}

async function getOrCreateSubmission(teamId: string) {
  const existing = await submissionRowForTeam(teamId);
  if (existing) return existing;
  const [team] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, teamId), eq(teamsTable.eventId, eventId))).limit(1);
  if (!team) throw new HttpError(404, "Team not found");
  const [created] = await db.insert(submissionsTable).values({
    id: randomUUID(),
    eventId,
    teamId,
    trackId: team.trackId,
    challengeId: team.challengeId,
  }).returning();
  return created;
}

const requiredFields = [
  ["projectTitle", "Project title"],
  ["trackId", "Track"],
  ["challengeId", "Challenge"],
  ["problemStatement", "Problem statement"],
  ["solutionSummary", "Solution summary"],
  ["technicalArchitecture", "Technical architecture"],
  ["repositoryUrl", "Repository URL"],
  ["technologies", "Technologies"],
  ["aiUsage", "AI usage"],
  ["preExistingComponents", "Pre-existing components"],
  ["hackathonWork", "Hackathon work"],
  ["securityPrivacyConsiderations", "Security and privacy considerations"],
  ["limitations", "Known limitations"],
  ["contributionTarget", "Contribution target"],
  ["thirtyDayMilestone", "30-day milestone"],
] as const;

async function runValidation(submission: typeof submissionsTable.$inferSelect) {
  const checks: Array<{ checkKey: string; status: "PASS" | "FAIL" | "WARN" | "SKIPPED"; message: string; details: Record<string, unknown> }> = [];
  const add = (checkKey: string, status: "PASS" | "FAIL" | "WARN" | "SKIPPED", message: string, details: Record<string, unknown> = {}) => checks.push({ checkKey, status, message, details });
  for (const [field, label] of requiredFields) {
    const value = submission[field];
    const complete = Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value.trim().length > 0 : Boolean(value);
    add(`required-${field}`, complete ? "PASS" : "FAIL", complete ? `${label} is present` : `${label} is required`);
  }
  const repo = parseGitHubRepositoryUrl(submission.repositoryUrl);
  add("repository-url-format", repo ? "PASS" : "FAIL", repo ? "Repository URL uses a supported public GitHub format" : "Use a public HTTPS GitHub repository URL such as https://github.com/org/repo");
  if (repo) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const metadataResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "Open-Finance-Build-Lab-Validator" },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (metadataResponse.ok) {
        const metadata = await metadataResponse.json() as { private?: boolean; full_name?: string; default_branch?: string; license?: { spdx_id?: string } | null };
        if (metadata.private) add("repository-public", "FAIL", "Repository is private; make it public before submitting");
        else add("repository-public", "PASS", "Repository is publicly accessible", { fullName: metadata.full_name, defaultBranch: metadata.default_branch });
        const readmeResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/readme`, {
          headers: { Accept: "application/vnd.github+json", "User-Agent": "Open-Finance-Build-Lab-Validator" },
        });
        add("readme-detected", readmeResponse.ok ? "PASS" : "FAIL", readmeResponse.ok ? "README detected" : "Add a README to the public repository");
        add("repository-metadata", "PASS", "Safe public repository metadata was read");
      } else if (metadataResponse.status === 404) {
        add("repository-public", "FAIL", "Repository was not found or is not publicly accessible");
        add("readme-detected", "SKIPPED", "README check was skipped because the repository is not accessible");
        add("repository-metadata", "SKIPPED", "Metadata check was skipped because the repository is not accessible");
      } else {
        add("repository-public", "WARN", "Repository accessibility could not be confirmed; check the public URL");
        add("readme-detected", "SKIPPED", "README check was skipped because GitHub did not respond with repository metadata");
        add("repository-metadata", "SKIPPED", "Metadata check was skipped");
      }
    } catch {
      add("repository-public", "WARN", "Repository accessibility could not be confirmed automatically; verify the public URL");
      add("readme-detected", "SKIPPED", "README check was skipped");
      add("repository-metadata", "SKIPPED", "Metadata check was skipped");
    }
  } else {
    add("repository-public", "SKIPPED", "Repository accessibility check was skipped");
    add("readme-detected", "SKIPPED", "README check was skipped");
    add("repository-metadata", "SKIPPED", "Metadata check was skipped");
  }
  add("demo-url-format", !submission.demoUrl || isValidHttpUrl(submission.demoUrl) ? "PASS" : "FAIL", !submission.demoUrl ? "No demo URL provided" : isValidHttpUrl(submission.demoUrl) ? "Demo URL has a valid web format" : "Demo URL must be an HTTP or HTTPS URL");
  add("documentation-url-format", !submission.documentationUrl || isValidHttpUrl(submission.documentationUrl) ? "PASS" : "FAIL", !submission.documentationUrl ? "No documentation URL provided" : isValidHttpUrl(submission.documentationUrl) ? "Documentation URL has a valid web format" : "Documentation URL must be an HTTP or HTTPS URL");
  add("finos-issue-pr-url-format", isGitHubIssueOrPullUrl(submission.finosIssuePrUrl) ? "PASS" : "FAIL", !submission.finosIssuePrUrl ? "No FINOS issue or PR URL provided" : isGitHubIssueOrPullUrl(submission.finosIssuePrUrl) ? "FINOS issue or PR URL has a valid GitHub format" : "Use a GitHub issue or pull request URL");
  const duplicate = submission.repositoryUrl.trim()
    ? await db.select({ id: submissionsTable.id, teamId: submissionsTable.teamId }).from(submissionsTable).where(and(eq(submissionsTable.eventId, eventId), sql`lower(${submissionsTable.repositoryUrl}) = ${normalizeRepositoryUrl(submission.repositoryUrl)}`, ne(submissionsTable.id, submission.id))).limit(1)
    : [];
  add("duplicate-repository", duplicate.length === 0 ? "PASS" : "FAIL", duplicate.length === 0 ? "No other submission uses this repository" : "This repository is already attached to another primary submission", duplicate[0] ? { submissionId: duplicate[0].id } : {});
  const textForSecretScan = [submission.aiUsage, submission.preExistingComponents, submission.hackathonWork, submission.securityPrivacyConsiderations, submission.problemStatement, submission.solutionSummary].join("\n");
  add("secret-safety-advisory", containsSecretPattern(textForSecretScan) ? "WARN" : "PASS", containsSecretPattern(textForSecretScan) ? "Advisory: review this text and remove any API keys, credentials, or secrets before submitting. This is not a security scan." : "No obvious secret-like phrases were detected in the submitted text. Never submit API keys or credentials.");
  return checks;
}

async function getSubmissionForUser(userId: string) {
  const membership = await activeTeamForUser(userId);
  if (!membership) return null;
  const submission = await submissionRowForTeam(membership.team.id);
  return submission ? { submission, team: membership.team } : { submission: await getOrCreateSubmission(membership.team.id), team: membership.team };
}

export async function getSubmissionStatusForUser(userId: string) {
  await syncDeadlineState();
  const result = await getSubmissionForUser(userId);
  return result?.submission.status ?? "NOT_STARTED";
}

router.use(requireAuth);

router.get("/me/submission", async (req, res, next) => {
  try {
    await syncDeadlineState();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const result = await getSubmissionForUser(dbUser.id);
    res.json(GetMySubmissionResponse.parse(result ? await responseFor(result.submission) : null));
  } catch (error) { next(error); }
});

router.put("/me/submission", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    await syncDeadlineState();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const parsed = SaveMySubmissionBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const result = await getSubmissionForUser(dbUser.id);
    if (!result) throw new HttpError(400, "Join a team before creating a submission");
    const config = await deadlineConfig();
    const deadline = await effectiveDeadline(result.submission.id, config);
    if (!canEditSubmission({ status: result.submission.status, deadlineAt: deadline, unlockedUntil: result.submission.unlockedUntil, lockAtDeadline: config.lockAtDeadline })) throw new HttpError(409, "This submission is locked. Ask an organizer for an audited unlock.");
    await validateReferences(parsed.data.trackId ?? null, parsed.data.challengeId ?? null);
    const data = {
      projectTitle: parsed.data.projectTitle.trim(),
      trackId: parsed.data.trackId ?? null,
      challengeId: parsed.data.challengeId ?? null,
      problemStatement: parsed.data.problemStatement.trim(),
      solutionSummary: parsed.data.solutionSummary.trim(),
      technicalArchitecture: parsed.data.technicalArchitecture.trim(),
      repositoryUrl: parsed.data.repositoryUrl.trim(),
      demoUrl: parsed.data.demoUrl?.trim() || null,
      documentationUrl: parsed.data.documentationUrl?.trim() || null,
      technologies: parsed.data.technologies.map((item) => item.trim()).filter(Boolean),
      aiUsage: parsed.data.aiUsage.trim(),
      preExistingComponents: parsed.data.preExistingComponents.trim(),
      hackathonWork: parsed.data.hackathonWork.trim(),
      securityPrivacyConsiderations: parsed.data.securityPrivacyConsiderations.trim(),
      limitations: parsed.data.limitations.trim(),
      contributionTarget: parsed.data.contributionTarget.trim(),
      finosIssuePrUrl: parsed.data.finosIssuePrUrl?.trim() || null,
      thirtyDayMilestone: parsed.data.thirtyDayMilestone.trim(),
      architectureDiagramUrl: parsed.data.architectureDiagramUrl?.trim() || null,
      screenshotUrls: parsed.data.screenshotUrls.map((item) => item.trim()).filter(Boolean),
      updatedAt: new Date(),
    };
    if (data.repositoryUrl) {
      const [duplicate] = await db.select({ id: submissionsTable.id }).from(submissionsTable).where(and(
        eq(submissionsTable.eventId, eventId),
        sql`lower(${submissionsTable.repositoryUrl}) = ${normalizeRepositoryUrl(data.repositoryUrl)}`,
        ne(submissionsTable.id, result.submission.id),
      )).limit(1);
      if (duplicate) throw new HttpError(409, "Another submission already uses this repository");
    }
    const [saved] = await db.update(submissionsTable).set(data).where(and(
      eq(submissionsTable.id, result.submission.id),
      eq(submissionsTable.eventId, eventId),
      inArray(submissionsTable.status, ["DRAFT", "READY", "VALID", "INVALID"]),
    )).returning();
    if (!saved) throw new HttpError(409, "The submission changed while it was being saved; reload and try again");
    await writeAudit(dbUser.id, "UPDATE_SUBMISSION", "submission", saved.id, {
      before: { status: result.submission.status, repositoryUrl: result.submission.repositoryUrl },
      after: { status: saved.status, repositoryUrl: saved.repositoryUrl },
    });
    res.json(SaveMySubmissionResponse.parse(await responseFor(saved)));
  } catch (error) { next(error); }
});

router.post("/me/submission/validate", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    await syncDeadlineState();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const result = await getSubmissionForUser(dbUser.id);
    if (!result) throw new HttpError(400, "Join a team before validating a submission");
    const config = await deadlineConfig();
    const deadline = await effectiveDeadline(result.submission.id, config);
    if (!canEditSubmission({ status: result.submission.status, deadlineAt: deadline, unlockedUntil: result.submission.unlockedUntil, lockAtDeadline: config.lockAtDeadline })) throw new HttpError(409, "This submission is locked. Ask an organizer for an audited unlock.");
    const [validating] = await db.update(submissionsTable).set({ status: "VALIDATING", updatedAt: new Date() }).where(and(
      eq(submissionsTable.id, result.submission.id),
      eq(submissionsTable.eventId, eventId),
      inArray(submissionsTable.status, ["DRAFT", "READY", "VALID", "INVALID"]),
    )).returning();
    if (!validating) throw new HttpError(409, "The submission changed while validation was starting; reload and try again");
    const checks = await runValidation(validating);
    await db.delete(submissionValidationChecksTable).where(eq(submissionValidationChecksTable.submissionId, validating.id));
    await db.insert(submissionValidationChecksTable).values(checks.map((check) => ({ id: randomUUID(), submissionId: validating.id, ...check })));
    const hasFailures = checks.some((check) => check.status === "FAIL");
    const [saved] = await db.update(submissionsTable).set({
      status: submissionStateAfterValidation(hasFailures, deadline),
      validationSummary: hasFailures
        ? `Automated checks found ${checks.filter((check) => check.status === "FAIL").length} issue(s).`
        : "Automated checks passed. Review advisory notes; automated checks do not verify security, license compliance, originality, or quality.",
      updatedAt: new Date(),
    }).where(and(eq(submissionsTable.id, validating.id), eq(submissionsTable.eventId, eventId), eq(submissionsTable.status, "VALIDATING"))).returning();
    if (!saved) throw new HttpError(409, "The submission changed while validation was running; ask an organizer to review it");
    await writeAudit(dbUser.id, "VALIDATE_SUBMISSION", "submission", saved.id, {
      before: { status: result.submission.status },
      after: { status: saved.status },
      metadata: { checks: checks.map((check) => ({ key: check.checkKey, status: check.status })) },
    });
    res.json(ValidateMySubmissionResponse.parse(await responseFor(saved)));
    if (hasFailures) {
      void notifyTeamMembers(eventId, saved.teamId, {
        type: "SUBMISSION_VALIDATION_ISSUE",
        title: "Submission validation found an issue",
        message: `Automated checks found ${checks.filter((check) => check.status === "FAIL").length} issue(s) in ${saved.projectTitle || "your submission"}.`,
        actionUrl: "/dashboard",
        dedupeKey: `submission-validation-issue:${saved.id}:${saved.updatedAt.toISOString()}`,
        metadata: { submissionId: saved.id, failureCount: checks.filter((check) => check.status === "FAIL").length },
      });
      void queueTeamEmail({
        eventId,
        teamId: saved.teamId,
        template: "submission_validation_issue",
        dedupeKey: `submission-validation-issue:${saved.id}:${saved.updatedAt.toISOString()}`,
        context: { projectTitle: saved.projectTitle, actionPath: "/dashboard" },
      });
    }
  } catch (error) { next(error); }
});

router.post("/me/submission/submit", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    await syncDeadlineState();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const result = await getSubmissionForUser(dbUser.id);
    if (!result) throw new HttpError(400, "Join a team before submitting");
    const config = await deadlineConfig();
    const deadline = await effectiveDeadline(result.submission.id, config);
    const checks = await checksForSubmission(result.submission.id);
    if (!checks.length || !canSubmitSubmission({ status: result.submission.status, hasValidationFailures: checks.some((check) => check.status === "FAIL"), deadlineAt: deadline, unlockedUntil: result.submission.unlockedUntil, lockAtDeadline: config.lockAtDeadline, allowLateSubmissions: config.allowLateSubmissions })) throw new HttpError(400, "Run automated checks and resolve every failure before submitting");
    const [saved] = await db.update(submissionsTable).set({ status: "SUBMITTED", submittedAt: new Date(), updatedAt: new Date() }).where(and(
      eq(submissionsTable.id, result.submission.id),
      eq(submissionsTable.eventId, eventId),
      inArray(submissionsTable.status, ["READY", "VALID", "LATE"]),
    )).returning();
    if (!saved) throw new HttpError(409, "The submission changed while it was being submitted; reload and try again");
    await writeAudit(dbUser.id, "SUBMIT_SUBMISSION", "submission", saved.id, {
      before: { status: result.submission.status },
      after: { status: saved.status },
    });
    res.json(SubmitMySubmissionResponse.parse(await responseFor(saved)));
    void queueTeamEmail({
      eventId,
      teamId: saved.teamId,
      template: "submission_received",
      dedupeKey: `submission-received:${saved.id}:${saved.submittedAt?.toISOString() ?? saved.updatedAt.toISOString()}`,
      context: { projectTitle: saved.projectTitle, actionPath: "/dashboard" },
    });
    void notifyTeamMembers(eventId, saved.teamId, {
      type: "SUBMISSION_RECEIVED",
      title: "Submission received",
      message: `${saved.projectTitle || "Your project"} was submitted for judging.`,
      actionUrl: "/dashboard",
      dedupeKey: `submission-received:${saved.id}:${saved.submittedAt?.toISOString() ?? saved.updatedAt.toISOString()}`,
      metadata: { submissionId: saved.id },
    });
  } catch (error) { next(error); }
});

router.post("/me/submission/withdraw", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const result = await getSubmissionForUser(dbUser.id);
    if (!result) throw new HttpError(404, "Submission not found");
    const config = await deadlineConfig();
    const deadline = await effectiveDeadline(result.submission.id, config);
    if (result.submission.status !== "SUBMITTED" || !canEditSubmission({ status: "SUBMITTED", deadlineAt: deadline, unlockedUntil: result.submission.unlockedUntil, lockAtDeadline: config.lockAtDeadline })) throw new HttpError(409, "Only an editable submitted submission can be withdrawn");
    const [saved] = await db.update(submissionsTable).set({ status: "WITHDRAWN", withdrawnAt: new Date(), updatedAt: new Date() }).where(and(
      eq(submissionsTable.id, result.submission.id),
      eq(submissionsTable.eventId, eventId),
      eq(submissionsTable.status, "SUBMITTED"),
    )).returning();
    if (!saved) throw new HttpError(409, "The submission changed while it was being withdrawn; reload and try again");
    await writeAudit(dbUser.id, "WITHDRAW_SUBMISSION", "submission", saved.id, {
      before: { status: result.submission.status },
      after: { status: saved.status },
    });
    res.json(WithdrawMySubmissionResponse.parse(await responseFor(saved)));
  } catch (error) { next(error); }
});

router.use("/admin", requireRole("ADMIN", "ORGANIZER"));

router.get("/admin/submissions", async (_req, res, next) => {
  try {
    await syncDeadlineState();
    const rows = await db.select().from(submissionsTable).where(eq(submissionsTable.eventId, eventId)).orderBy(desc(submissionsTable.updatedAt));
    res.json(ListAdminSubmissionsResponse.parse(await Promise.all(rows.map((row) => responseFor(row, true)))));
  } catch (error) { next(error); }
});

router.post("/admin/submissions/:id/unlock", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const params = UnlockAdminSubmissionParams.parse(req.params);
    const parsed = UnlockAdminSubmissionBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.reason.trim()) throw new HttpError(400, "An unlock reason is required");
    const [existing] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.id, params.id), eq(submissionsTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Submission not found");
    const now = new Date();
    const [saved] = await db.update(submissionsTable).set({ status: "DRAFT", unlockedUntil: new Date(now.getTime() + unlockDurationMs), unlockedByUserId: dbUser.id, unlockReason: parsed.data.reason.trim(), updatedAt: now }).where(eq(submissionsTable.id, existing.id)).returning();
    await writeAudit(dbUser.id, "UNLOCK_SUBMISSION", "submission", existing.id, { before: { status: existing.status }, after: { status: saved.status }, reason: parsed.data.reason.trim(), unlockedUntil: saved.unlockedUntil?.toISOString() });
    res.json(UnlockAdminSubmissionResponse.parse(await responseFor(saved, true)));
  } catch (error) { next(error); }
});

router.post("/admin/submissions/:id/relock", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!reason) throw new HttpError(400, "A relock reason is required");
    const [existing] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.id, req.params.id), eq(submissionsTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Submission not found");
    const [saved] = await db.update(submissionsTable).set({ status: "LOCKED", unlockedUntil: null, lockedAt: new Date(), updatedAt: new Date() }).where(and(eq(submissionsTable.id, existing.id), eq(submissionsTable.eventId, eventId))).returning();
    await writeAudit(dbUser.id, "RELOCK_SUBMISSION", "submission", saved.id, { before: { status: existing.status }, after: { status: saved.status }, reason });
    res.json(await responseFor(saved, true));
  } catch (error) { next(error); }
});

router.get("/admin/submission-deadline", async (_req, res, next) => {
  try {
    res.json(GetAdminSubmissionDeadlineResponse.parse(await deadlineConfig()));
  } catch (error) { next(error); }
});

router.put("/admin/submission-deadline", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const parsed = UpdateAdminSubmissionDeadlineBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (parsed.data.deadlineAt && Number.isNaN(parsed.data.deadlineAt.getTime())) throw new HttpError(400, "Deadline must be a valid date");
    const values = { eventId, deadlineAt: parsed.data.deadlineAt ?? null, timezone: parsed.data.timezone.trim() || "America/New_York", lockAtDeadline: parsed.data.lockAtDeadline, markIncompleteLate: parsed.data.markIncompleteLate, allowLateSubmissions: parsed.data.allowLateSubmissions, updatedAt: new Date() };
    await db.insert(submissionDeadlineConfigTable).values(values).onConflictDoUpdate({ target: submissionDeadlineConfigTable.eventId, set: values });
    await db.insert(auditLogsTable).values({ id: randomUUID(), eventId, action: "UPDATE_SUBMISSION_DEADLINE", entityType: "submission_deadline", entityId: eventId, actorUserId: dbUser.id, changes: sanitizeAuditChanges({ ...values, deadlineAt: values.deadlineAt?.toISOString() ?? null }) });
    res.json(UpdateAdminSubmissionDeadlineResponse.parse(await deadlineConfig()));
  } catch (error) { next(error); }
});

async function extensionResponse(extension: typeof submissionExtensionsTable.$inferSelect) {
  const [[submission], [team]] = await Promise.all([
    db.select().from(submissionsTable).where(and(eq(submissionsTable.id, extension.submissionId), eq(submissionsTable.eventId, extension.eventId))).limit(1),
    db.select().from(teamsTable).where(and(eq(teamsTable.id, extension.submissionId), eq(teamsTable.eventId, extension.eventId))).limit(1),
  ]);
  const [actualTeam] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, submission?.teamId ?? ""), eq(teamsTable.eventId, extension.eventId))).limit(1);
  return { id: extension.id, submissionId: extension.submissionId, submissionProjectTitle: submission?.projectTitle ?? "Submission", teamName: actualTeam?.name ?? team?.name ?? "Team", newDeadlineAt: extension.newDeadlineAt, reason: extension.reason, grantedByUserId: extension.grantedByUserId, createdAt: extension.createdAt };
}

router.get("/admin/submission-extensions", async (_req, res, next) => {
  try {
    const extensions = await db.select().from(submissionExtensionsTable).where(eq(submissionExtensionsTable.eventId, eventId)).orderBy(desc(submissionExtensionsTable.createdAt));
    res.json(ListAdminSubmissionExtensionsResponse.parse(await Promise.all(extensions.map(extensionResponse))));
  } catch (error) { next(error); }
});

router.post("/admin/submission-extensions", async (req, res, next) => {
  try {
    await assertSubmissionLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) throw new HttpError(401, "Authenticated user could not be provisioned");
    const parsed = CreateAdminSubmissionExtensionBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (parsed.data.newDeadlineAt.getTime() <= Date.now()) throw new HttpError(400, "Emergency extension must be in the future");
    if (!parsed.data.reason.trim()) throw new HttpError(400, "An extension reason is required");
    const [submission] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.id, parsed.data.submissionId), eq(submissionsTable.eventId, eventId))).limit(1);
    if (!submission) throw new HttpError(404, "Submission not found");
    const [extension] = await db.insert(submissionExtensionsTable).values({ id: randomUUID(), eventId, submissionId: submission.id, newDeadlineAt: parsed.data.newDeadlineAt, reason: parsed.data.reason.trim(), grantedByUserId: dbUser.id }).returning();
    if (["LATE", "LOCKED"].includes(submission.status)) {
      await db.update(submissionsTable).set({ status: "DRAFT", unlockedUntil: null, updatedAt: new Date() }).where(and(eq(submissionsTable.id, submission.id), eq(submissionsTable.eventId, eventId)));
    }
    await writeAudit(dbUser.id, "DEADLINE_EXTENSION", "submission", submission.id, { newDeadlineAt: parsed.data.newDeadlineAt.toISOString(), reason: parsed.data.reason.trim() });
    res.status(201).json(CreateAdminSubmissionExtensionResponse.parse(await extensionResponse(extension)));
  } catch (error) { next(error); }
});

router.get("/admin/validation-failures", async (_req, res, next) => {
  try {
    const rows = await db.select({ check: submissionValidationChecksTable, submission: submissionsTable, team: teamsTable }).from(submissionValidationChecksTable).innerJoin(submissionsTable, eq(submissionsTable.id, submissionValidationChecksTable.submissionId)).innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId))).where(and(eq(submissionsTable.eventId, eventId), eq(submissionValidationChecksTable.status, "FAIL"))).orderBy(desc(submissionValidationChecksTable.checkedAt));
    res.json(ListAdminValidationFailuresResponse.parse(rows.map(({ check, submission, team }) => ({ id: check.id, checkKey: check.checkKey, status: check.status, message: check.message, details: check.details, checkedAt: check.checkedAt, submissionId: submission.id, projectTitle: submission.projectTitle, teamName: team.name }))));
  } catch (error) { next(error); }
});

export default router;