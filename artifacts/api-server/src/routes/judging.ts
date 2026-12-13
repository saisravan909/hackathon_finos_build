import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  ConflictDeclarationInput,
  CreateAdminJudgeBody,
  CreateAdminJudgeResponse,
  CreateAdminJudgingAssignmentBody,
  CreateAdminJudgingAssignmentResponse,
  CreateAdminJudgingAwardBody,
  CreateAdminJudgingAwardResponse,
  DeclareJudgeConflictBody,
  DeclareJudgeConflictParams,
  DeclareJudgeConflictResponse,
  GenerateAdminJudgingAssignmentsBody,
  GenerateAdminJudgingAssignmentsResponse,
  GetAdminJudgingAnalysisResponse,
  GetAdminJudgingConfigResponse,
  GetAdminJudgingPlanParams,
  GetAdminJudgingPlanResponse,
  GetAdminJudgingProgressResponse,
  GetJudgeAssignmentParams,
  GetJudgeAssignmentResponse,
  GetJudgeDashboardResponse,
  GetJudgeProfileResponse,
  JudgeScoreInput,
  ListAdminFinalistsResponse,
  ListAdminJudgingAwardsResponse,
  ListAdminJudgingPlansResponse,
  ListAdminJudgesResponse,
  PublishAdminJudgingPlanParams,
  PublishAdminJudgingPlanResponse,
  ReopenAdminJudgeScoreBody,
  ReopenAdminJudgeScoreParams,
  ReopenAdminJudgeScoreResponse,
  SaveJudgeProfileBody,
  SaveJudgeProfileResponse,
  SaveJudgeScoreBody,
  SaveJudgeScoreParams,
  SaveJudgeScoreResponse,
  SubmitJudgeScoreParams,
  SubmitJudgeScoreResponse,
  UpdateAdminFinalistBody,
  UpdateAdminFinalistParams,
  UpdateAdminFinalistResponse,
  UpdateAdminJudgeBody,
  UpdateAdminJudgeParams,
  UpdateAdminJudgeResponse,
  UpdateAdminJudgingConfigBody,
  UpdateAdminJudgingConfigResponse,
  ConfirmAdminJudgingAwardParams,
  ConfirmAdminJudgingAwardResponse,
  FinalistReviewInput,
} from "@workspace/api-zod";
import {
  auditLogsTable,
  db,
  eventsTable,
  judgingAwardsTable,
  judgingAssignmentPlansTable,
  judgingAssignmentsTable,
  judgingConfigTable,
  judgingReviewsTable,
  judgingScoreCriteriaTable,
  judgingScoresTable,
  judgeProfilesTable,
  submissionsTable,
  teamMembersTable,
  teamsTable,
  tracksTable,
  userRolesTable,
  usersTable,
} from "@workspace/db";
import { getAuthenticatedRequest, requireAuth, requireRole } from "../middlewares/auth";
import { queueEventEmail, queueTeamEmail } from "../lib/email";
import { sanitizeAuditChanges } from "../lib/security";
import {
  criterionFor,
  generateAssignmentSuggestions,
  hasConflict,
  isConflictOverrideAuthorized,
  median,
  REQUIRED_REVIEW_CHECKS,
  RUBRIC,
  scoreAnalytics,
  totalScore,
  validateCriteria,
  winnerChecklistComplete,
  type AssignmentProject,
  type JudgeCandidate,
} from "./judging-rules";
import { configuredEventId } from "../lib/event-context";
import { eventOperationError } from "./event-rules";
import { notifyJudge, notifyTeamMembers } from "../lib/notifications";

const router: IRouter = Router();
const eventId = configuredEventId();

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

async function assertJudgingLifecycle() {
  const [event] = await db
    .select({ state: eventsTable.state })
    .from(eventsTable)
    .where(eq(eventsTable.id, eventId))
    .limit(1);
  if (!event || event.state !== "JUDGING") {
    throw new HttpError(409, "Judging is not open for this event phase");
  }
}

async function assertJudgingOperation(operation: "JUDGING" | "JUDGING_SETUP" | "FINALIST_SELECTION" | "AWARD_DRAFT" | "AWARD_PUBLICATION") {
  const [event] = await db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1);
  const message = eventOperationError(operation, event?.state ?? "");
  if (message) throw new HttpError(409, message);
}

function iso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

function cleanList(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean);
}

function profileResponse(profile: typeof judgeProfilesTable.$inferSelect) {
  return {
    id: profile.id,
    userId: profile.userId,
    name: profile.name,
    organization: profile.organization,
    title: profile.title,
    expertise: profile.expertise,
    tracks: profile.tracks,
    conflictOrganizations: profile.conflictOrganizations,
    conflictTeamsProjects: profile.conflictTeamsProjects,
    availability: profile.availability,
    conflictDeclared: profile.conflictDeclared,
    conflictDeclaredAt: iso(profile.conflictDeclaredAt),
    active: profile.active,
  };
}

async function writeAudit(actorUserId: string, action: string, entityType: string, entityId: string, changes: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({ id: randomUUID(), eventId, action, entityType, entityId, actorUserId, changes: sanitizeAuditChanges(changes) });
}

async function configRow() {
  const [config] = await db.select().from(judgingConfigTable).where(eq(judgingConfigTable.eventId, eventId)).limit(1);
  return config ?? {
    eventId,
    judgesPerSubmission: 3,
    outlierThreshold: 20,
    updatedAt: new Date(),
  };
}

async function profileForUser(userId: string) {
  const [profile] = await db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.eventId, eventId), eq(judgeProfilesTable.userId, userId))).limit(1);
  return profile;
}

async function scoreForAssignment(assignmentId: string) {
  const [score] = await db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.eventId, eventId), eq(judgingScoresTable.assignmentId, assignmentId))).limit(1);
  if (!score) return null;
  const criteria = await db.select().from(judgingScoreCriteriaTable).where(eq(judgingScoreCriteriaTable.scoreId, score.id));
  return scoreResponse(score, criteria);
}

function scoreResponse(score: typeof judgingScoresTable.$inferSelect, criteria: Array<typeof judgingScoreCriteriaTable.$inferSelect>) {
  const byKey = new Map(criteria.map((criterion) => [criterion.criterionKey, criterion]));
  return {
    id: score.id,
    assignmentId: score.assignmentId,
    status: score.status,
    criteria: RUBRIC.map((criterion) => ({
      key: criterion.key,
      label: criterion.label,
      maximum: criterion.maximum,
      score: byKey.get(criterion.key)?.score ?? 0,
      note: byKey.get(criterion.key)?.note ?? "",
    })),
    total: totalScore(criteria),
    overallComments: score.overallComments,
    submittedAt: iso(score.submittedAt),
    lockedAt: iso(score.lockedAt),
    updatedAt: score.updatedAt.toISOString(),
  };
}

async function assignmentDetail(assignment: typeof judgingAssignmentsTable.$inferSelect) {
  const [[submission], [team]] = await Promise.all([
    db.select().from(submissionsTable).where(and(eq(submissionsTable.id, assignment.submissionId), eq(submissionsTable.eventId, assignment.eventId))).limit(1),
    db.select().from(teamsTable).where(and(eq(teamsTable.id, assignment.submissionId), eq(teamsTable.eventId, assignment.eventId))).limit(1),
  ]);
  const [actualTeam] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, submission?.teamId ?? ""), eq(teamsTable.eventId, assignment.eventId))).limit(1);
  if (!submission) throw new HttpError(404, "Submission not found");
  const score = await scoreForAssignment(assignment.id);
  return {
    id: assignment.id,
    submissionId: assignment.submissionId,
    projectTitle: submission.projectTitle,
    teamName: actualTeam?.name ?? team?.name ?? "Team",
    problemStatement: submission.problemStatement,
    solutionSummary: submission.solutionSummary,
    technicalArchitecture: submission.technicalArchitecture,
    repositoryUrl: submission.repositoryUrl,
    demoUrl: submission.demoUrl,
    documentationUrl: submission.documentationUrl,
    technologies: submission.technologies,
    contributionTarget: submission.contributionTarget,
    score,
    status: assignment.status,
    canScore: assignment.status === "ASSIGNED" && Boolean(score?.status !== "SUBMITTED"),
  };
}

async function assignmentSuggestion(assignment: typeof judgingAssignmentsTable.$inferSelect) {
  const [[submission], [team], [judge], [score]] = await Promise.all([
    db.select().from(submissionsTable).where(and(eq(submissionsTable.id, assignment.submissionId), eq(submissionsTable.eventId, assignment.eventId))).limit(1),
    db.select().from(teamsTable).where(and(eq(teamsTable.id, assignment.submissionId), eq(teamsTable.eventId, assignment.eventId))).limit(1),
    db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.id, assignment.judgeProfileId), eq(judgeProfilesTable.eventId, assignment.eventId))).limit(1),
    db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.eventId, assignment.eventId), eq(judgingScoresTable.assignmentId, assignment.id))).limit(1),
  ]);
  const [actualTeam] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, submission?.teamId ?? ""), eq(teamsTable.eventId, assignment.eventId))).limit(1);
  return {
    id: assignment.id,
    submissionId: assignment.submissionId,
    projectTitle: submission?.projectTitle ?? "Submission",
    teamName: actualTeam?.name ?? team?.name ?? "Team",
    judgeProfileId: assignment.judgeProfileId,
    judgeName: judge?.name ?? "Judge",
    status: assignment.status,
    matchScore: assignment.matchScore,
    matchReasons: assignment.matchReasons,
    conflictReason: assignment.conflictReason,
    scoreStatus: score?.status ?? "NOT_STARTED",
  };
}

async function planResponse(plan: typeof judgingAssignmentPlansTable.$inferSelect) {
  const rows = await db.select().from(judgingAssignmentsTable).where(and(eq(judgingAssignmentsTable.eventId, plan.eventId), eq(judgingAssignmentsTable.planId, plan.id))).orderBy(asc(judgingAssignmentsTable.assignedAt));
  const assignments = await Promise.all(rows.map(assignmentSuggestion));
  const judges = await db.select().from(judgeProfilesTable).where(eq(judgeProfilesTable.eventId, eventId));
  const workload = judges.map((judge) => ({
    judgeProfileId: judge.id,
    judgeName: judge.name,
    assignments: rows.filter((row) => row.judgeProfileId === judge.id && row.status !== "REVOKED").length,
  }));
  const submissions = await db.select({ id: submissionsTable.id, projectTitle: submissionsTable.projectTitle }).from(submissionsTable).where(and(eq(submissionsTable.eventId, eventId), inArray(submissionsTable.status, ["VALID", "SUBMITTED", "LOCKED"]), eq(submissionsTable.isPrimary, true)));
  const coverage = submissions.map((submission) => ({
    submissionId: submission.id,
    projectTitle: submission.projectTitle,
    assigned: rows.filter((row) => row.submissionId === submission.id && row.status !== "REVOKED").length,
    target: plan.targetJudgesPerSubmission,
  }));
  return {
    id: plan.id,
    status: plan.status,
    targetJudgesPerSubmission: plan.targetJudgesPerSubmission,
    generatedAt: plan.generatedAt.toISOString(),
    reviewedAt: iso(plan.reviewedAt),
    publishedAt: iso(plan.publishedAt),
    notes: plan.notes,
    assignments,
    workload,
    coverage,
    excludedCount: Math.max(0, coverage.reduce((count, item) => count + Math.max(0, item.target - item.assigned), 0)),
    projectCount: submissions.length,
  };
}

async function publishedAssignmentsForJudge(profileId: string) {
  return db.select({ assignment: judgingAssignmentsTable })
    .from(judgingAssignmentsTable)
    .innerJoin(judgingAssignmentPlansTable, and(eq(judgingAssignmentPlansTable.id, judgingAssignmentsTable.planId), eq(judgingAssignmentPlansTable.eventId, judgingAssignmentsTable.eventId)))
    .where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.judgeProfileId, profileId), eq(judgingAssignmentPlansTable.status, "PUBLISHED")))
    .orderBy(desc(judgingAssignmentsTable.assignedAt));
}

async function ensureReview(submissionId: string, status: "ELIGIBLE" | "UNDER_REVIEW" | "FINALIST" | "WINNER" | "NOT_SELECTED" = "ELIGIBLE") {
  await db.insert(judgingReviewsTable).values({ id: randomUUID(), eventId, submissionId, status }).onConflictDoNothing({ target: [judgingReviewsTable.eventId, judgingReviewsTable.submissionId] });
  const [review] = await db.select().from(judgingReviewsTable).where(and(eq(judgingReviewsTable.eventId, eventId), eq(judgingReviewsTable.submissionId, submissionId))).limit(1);
  return review;
}

async function finalistResponse(review: typeof judgingReviewsTable.$inferSelect) {
  const [[submission], [team], track] = await Promise.all([
    db.select().from(submissionsTable).where(and(eq(submissionsTable.id, review.submissionId), eq(submissionsTable.eventId, review.eventId))).limit(1),
    db.select().from(teamsTable).where(and(eq(teamsTable.id, review.submissionId), eq(teamsTable.eventId, review.eventId))).limit(1),
    submissionOrNullTrack(review.submissionId, review.eventId),
  ]);
  const [actualTeam] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, submission?.teamId ?? ""), eq(teamsTable.eventId, review.eventId))).limit(1);
  return {
    id: review.id,
    submissionId: review.submissionId,
    projectTitle: submission?.projectTitle ?? "Submission",
    teamName: actualTeam?.name ?? team?.name ?? "Team",
    trackName: track?.name ?? null,
    status: review.status,
    submissionValid: review.submissionValid,
    repositoryAccessible: review.repositoryAccessible,
    eligibilityChecked: review.eligibilityChecked,
    conflictsResolved: review.conflictsResolved,
    scoringComplete: review.scoringComplete,
    manualReviewComplete: review.manualReviewComplete,
    reviewerNotes: review.reviewerNotes,
    checklistComplete: winnerChecklistComplete(review),
  };
}

async function submissionOrNullTrack(submissionId: string, scopedEventId = eventId) {
  const [row] = await db.select({ track: tracksTable }).from(submissionsTable).leftJoin(tracksTable, and(eq(tracksTable.id, submissionsTable.trackId), eq(tracksTable.eventId, submissionsTable.eventId))).where(and(eq(submissionsTable.id, submissionId), eq(submissionsTable.eventId, scopedEventId))).limit(1);
  return row?.track;
}

async function awardResponse(award: typeof judgingAwardsTable.$inferSelect) {
  const [[track], [submission]] = await Promise.all([
    db.select().from(tracksTable).where(and(eq(tracksTable.id, award.trackId), eq(tracksTable.eventId, award.eventId))).limit(1),
    db.select().from(submissionsTable).where(and(eq(submissionsTable.id, award.submissionId), eq(submissionsTable.eventId, award.eventId))).limit(1),
  ]);
  return {
    id: award.id,
    trackId: award.trackId,
    trackName: track?.name ?? "Track",
    submissionId: award.submissionId,
    projectTitle: submission?.projectTitle ?? "Submission",
    label: award.label,
    status: award.status,
    confirmedAt: iso(award.confirmedAt),
  };
}

router.use(requireAuth);

const judgeRouter: IRouter = Router();
judgeRouter.use(requireRole("JUDGE"));

judgeRouter.get("/judge/profile", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const profile = await profileForUser(dbUser!.id);
    res.json(GetJudgeProfileResponse.parse(profile ? profileResponse(profile) : null));
  } catch (error) { next(error); }
});

judgeRouter.put("/judge/profile", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = SaveJudgeProfileBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (!parsed.data.conflictDeclared) throw new HttpError(400, "Conflict-of-interest declaration is required before judging");
    const values = {
      eventId,
      userId: dbUser!.id,
      name: parsed.data.name.trim(),
      organization: parsed.data.organization.trim(),
      title: parsed.data.title.trim(),
      expertise: cleanList(parsed.data.expertise),
      tracks: cleanList(parsed.data.tracks),
      conflictOrganizations: cleanList(parsed.data.conflictOrganizations),
      conflictTeamsProjects: cleanList(parsed.data.conflictTeamsProjects),
      availability: parsed.data.availability.trim(),
      conflictDeclared: true,
      conflictDeclaredAt: new Date(),
      active: parsed.data.active,
      updatedAt: new Date(),
    };
    const [existing] = await db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.eventId, eventId), eq(judgeProfilesTable.userId, dbUser!.id))).limit(1);
    const [profile] = existing
      ? await db.update(judgeProfilesTable).set(values).where(eq(judgeProfilesTable.id, existing.id)).returning()
      : await db.insert(judgeProfilesTable).values({ id: randomUUID(), ...values }).returning();
    await writeAudit(dbUser!.id, "UPDATE_JUDGE_PROFILE", "judge_profile", profile.id, { conflictDeclared: true, active: profile.active });
    res.json(SaveJudgeProfileResponse.parse(profileResponse(profile)));
  } catch (error) { next(error); }
});

judgeRouter.get("/judge/dashboard", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const profile = await profileForUser(dbUser!.id);
    if (!profile) throw new HttpError(404, "Judge profile has not been created by an organizer");
    const rows = await publishedAssignmentsForJudge(profile.id);
    const assignments = await Promise.all(rows.map(({ assignment }) => assignmentSuggestion(assignment)));
    const completed = assignments.filter((assignment) => assignment.scoreStatus === "SUBMITTED" || assignment.status === "COMPLETED").length;
    res.json(GetJudgeDashboardResponse.parse({ profile: profileResponse(profile), assignments, completed, remaining: assignments.length - completed }));
  } catch (error) { next(error); }
});

async function ownAssignment(req: Parameters<Parameters<typeof judgeRouter.get>[1]>[0]) {
  const { dbUser } = getAuthenticatedRequest(req);
  const profile = await profileForUser(dbUser!.id);
  if (!profile) throw new HttpError(404, "Judge profile not found");
  const [assignment] = await db.select({ assignment: judgingAssignmentsTable })
    .from(judgingAssignmentsTable)
    .innerJoin(judgingAssignmentPlansTable, and(eq(judgingAssignmentPlansTable.id, judgingAssignmentsTable.planId), eq(judgingAssignmentPlansTable.eventId, judgingAssignmentsTable.eventId)))
    .where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.id, String(req.params.id)), eq(judgingAssignmentsTable.judgeProfileId, profile.id), eq(judgingAssignmentPlansTable.status, "PUBLISHED")))
    .limit(1);
  if (!assignment) throw new HttpError(404, "Judge assignment not found");
  return { dbUser: dbUser!, profile, assignment: assignment.assignment };
}

judgeRouter.get("/judge/assignments/:id", async (req, res, next) => {
  try {
    const params = GetJudgeAssignmentParams.parse(req.params);
    req.params.id = params.id;
    const { assignment } = await ownAssignment(req);
    res.json(GetJudgeAssignmentResponse.parse(await assignmentDetail(assignment)));
  } catch (error) { next(error); }
});

judgeRouter.post("/judge/assignments/:id/conflict", async (req, res, next) => {
  try {
    await assertJudgingLifecycle();
    const params = DeclareJudgeConflictParams.parse(req.params);
    req.params.id = params.id;
    const { dbUser, assignment } = await ownAssignment(req);
    const parsed = DeclareJudgeConflictBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.reason.trim()) throw new HttpError(400, "A conflict reason is required");
    const [updated] = await db.update(judgingAssignmentsTable).set({ status: "CONFLICT", conflictReason: parsed.data.reason.trim(), conflictDeclaredAt: new Date() }).where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.id, assignment.id))).returning();
    await writeAudit(dbUser.id, "DECLARE_JUDGE_CONFLICT", "judging_assignment", assignment.id, { reason: parsed.data.reason.trim() });
    res.json(DeclareJudgeConflictResponse.parse(await assignmentDetail(updated)));
  } catch (error) { next(error); }
});

async function scoreRequest(req: Parameters<Parameters<typeof judgeRouter.put>[1]>[0], body: unknown, submit: boolean) {
  await assertJudgingLifecycle();
  const { dbUser, profile, assignment } = await ownAssignment(req);
  if (!profile.conflictDeclared) throw new HttpError(403, "A conflict-of-interest declaration is required before scoring");
  if (assignment.status !== "ASSIGNED") throw new HttpError(409, "Conflicted or revoked assignments cannot be scored");
  const parsed = SaveJudgeScoreBody.safeParse(body);
  if (!parsed.success) throw new HttpError(400, parsed.error.message);
  const errors = validateCriteria(parsed.data.criteria, parsed.data.overallComments);
  if (errors.length) throw new HttpError(400, errors.join("; "));
  const now = new Date();
  const [existing] = await db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.eventId, eventId), eq(judgingScoresTable.assignmentId, assignment.id))).limit(1);
  if (existing?.status === "SUBMITTED") throw new HttpError(409, "Submitted scores are locked until an organizer reopens them");
  const { score, criteria } = await db.transaction(async (tx) => {
    const [currentAssignment] = await tx.select({ status: judgingAssignmentsTable.status })
      .from(judgingAssignmentsTable)
      .where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.id, assignment.id), eq(judgingAssignmentsTable.status, "ASSIGNED")))
      .limit(1);
    if (!currentAssignment) throw new HttpError(409, "This assignment is no longer available for scoring");
    const [currentScore] = existing
      ? await tx.update(judgingScoresTable).set({ status: submit ? "SUBMITTED" : "DRAFT", overallComments: parsed.data.overallComments.trim(), submittedAt: submit ? now : existing.submittedAt, lockedAt: submit ? now : null, updatedAt: now }).where(and(
         eq(judgingScoresTable.eventId, eventId),
         eq(judgingScoresTable.id, existing.id),
        ne(judgingScoresTable.status, "SUBMITTED"),
      )).returning()
      : await tx.insert(judgingScoresTable).values({ id: randomUUID(), eventId, assignmentId: assignment.id, status: submit ? "SUBMITTED" : "DRAFT", overallComments: parsed.data.overallComments.trim(), submittedAt: submit ? now : null, lockedAt: submit ? now : null, updatedAt: now }).returning();
    if (!currentScore) throw new HttpError(409, "This score was submitted by another request; reload the assignment");
    const criteriaRows = parsed.data.criteria.map((criterion) => ({ id: randomUUID(), scoreId: currentScore.id, criterionKey: criterion.criterionKey, score: criterion.score, note: criterion.note.trim() }));
    await tx.delete(judgingScoreCriteriaTable).where(eq(judgingScoreCriteriaTable.scoreId, currentScore.id));
    await tx.insert(judgingScoreCriteriaTable).values(criteriaRows);
    if (submit) {
       const [completed] = await tx.update(judgingAssignmentsTable).set({ status: "COMPLETED", completedAt: now }).where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.id, assignment.id), eq(judgingAssignmentsTable.status, "ASSIGNED"))).returning();
      if (!completed) throw new HttpError(409, "This assignment was completed by another request");
    }
    return { score: currentScore, criteria: criteriaRows };
  });
  await writeAudit(dbUser.id, submit ? "SUBMIT_JUDGE_SCORE" : "SAVE_JUDGE_SCORE", "judging_score", score.id, { assignmentId: assignment.id, status: score.status, total: totalScore(parsed.data.criteria) });
  return scoreResponse(score, criteria);
}

judgeRouter.put("/judge/assignments/:id/score", async (req, res, next) => {
  try {
    const params = SaveJudgeScoreParams.parse(req.params);
    req.params.id = params.id;
    res.json(SaveJudgeScoreResponse.parse(await scoreRequest(req, req.body, false)));
  } catch (error) { next(error); }
});

judgeRouter.post("/judge/assignments/:id/submit", async (req, res, next) => {
  try {
    const params = SubmitJudgeScoreParams.parse(req.params);
    req.params.id = params.id;
    const { assignment } = await ownAssignment(req);
    const score = await scoreForAssignment(assignment.id);
    if (!score) throw new HttpError(400, "Save a complete score draft before submitting");
    res.json(SubmitJudgeScoreResponse.parse(await scoreRequest(req, { criteria: score.criteria.map((criterion) => ({ criterionKey: criterion.key, score: criterion.score, note: criterion.note })), overallComments: score.overallComments }, true)));
  } catch (error) { next(error); }
});

const adminRouter: IRouter = Router();
adminRouter.use(requireRole("ADMIN", "ORGANIZER"));

adminRouter.get("/admin/judging/config", async (_req, res, next) => {
  try {
    const config = await configRow();
    res.json(GetAdminJudgingConfigResponse.parse({ ...config, updatedAt: config.updatedAt.toISOString() }));
  } catch (error) { next(error); }
});

adminRouter.put("/admin/judging/config", async (req, res, next) => {
  try {
    await assertJudgingOperation("JUDGING_SETUP");
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateAdminJudgingConfigBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (!Number.isInteger(parsed.data.judgesPerSubmission) || parsed.data.judgesPerSubmission < 1 || parsed.data.judgesPerSubmission > 10) throw new HttpError(400, "Judges per submission must be an integer from 1 to 10");
    if (!Number.isFinite(parsed.data.outlierThreshold) || parsed.data.outlierThreshold <= 0) throw new HttpError(400, "Outlier threshold must be greater than zero");
    const values = { eventId, judgesPerSubmission: parsed.data.judgesPerSubmission, outlierThreshold: parsed.data.outlierThreshold, updatedAt: new Date() };
    await db.insert(judgingConfigTable).values(values).onConflictDoUpdate({ target: judgingConfigTable.eventId, set: values });
    await writeAudit(dbUser!.id, "UPDATE_JUDGING_CONFIG", "judging_config", eventId, parsed.data);
    const config = await configRow();
    res.json(UpdateAdminJudgingConfigResponse.parse({ ...config, updatedAt: config.updatedAt.toISOString() }));
  } catch (error) { next(error); }
});

async function saveAdminJudge(req: Parameters<Parameters<typeof adminRouter.post>[1]>[0], body: unknown, id?: string) {
  await assertJudgingOperation("JUDGING_SETUP");
  const { dbUser } = getAuthenticatedRequest(req);
  const parsed = id ? UpdateAdminJudgeBody.safeParse(body) : CreateAdminJudgeBody.safeParse(body);
  if (!parsed.success) throw new HttpError(400, parsed.error.message);
  const values = {
    eventId,
    userId: parsed.data.userId,
    name: parsed.data.name.trim(),
    organization: parsed.data.organization.trim(),
    title: parsed.data.title.trim(),
    expertise: cleanList(parsed.data.expertise),
    tracks: cleanList(parsed.data.tracks),
    conflictOrganizations: cleanList(parsed.data.conflictOrganizations),
    conflictTeamsProjects: cleanList(parsed.data.conflictTeamsProjects),
    availability: parsed.data.availability.trim(),
    conflictDeclared: parsed.data.conflictDeclared,
    conflictDeclaredAt: parsed.data.conflictDeclared ? new Date() : null,
    active: parsed.data.active,
    updatedAt: new Date(),
  };
  const [user] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, values.userId)).limit(1);
  if (!user) throw new HttpError(400, "Judge user was not found");
  await db.insert(userRolesTable).values({ userId: values.userId, role: "JUDGE" }).onConflictDoNothing();
  await writeAudit(dbUser!.id, "ROLE_CHANGE", "user_role", values.userId, { role: "JUDGE", eventId });
  const existing = id ? (await db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.id, id), eq(judgeProfilesTable.eventId, eventId))).limit(1))[0] : (await db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.eventId, eventId), eq(judgeProfilesTable.userId, values.userId))).limit(1))[0];
  const [profile] = existing ? await db.update(judgeProfilesTable).set(values).where(eq(judgeProfilesTable.id, existing.id)).returning() : await db.insert(judgeProfilesTable).values({ id: randomUUID(), ...values }).returning();
  await writeAudit(dbUser!.id, existing ? "UPDATE_JUDGE_PROFILE" : "CREATE_JUDGE_PROFILE", "judge_profile", profile.id, { userId: profile.userId, active: profile.active, conflictDeclared: profile.conflictDeclared });
  return profile;
}

adminRouter.post("/admin/judging/assignments", async (req, res, next) => {
  try {
    await assertJudgingOperation("JUDGING_SETUP");
    const { dbUser, dbRoles } = getAuthenticatedRequest(req);
    const parsed = CreateAdminJudgingAssignmentBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const overrideReason = parsed.data.overrideReason?.trim();
    const canOverride = isConflictOverrideAuthorized(dbRoles ?? [], parsed.data.overrideConflict, overrideReason);
    if (parsed.data.overrideConflict && !canOverride) {
      throw new HttpError(403, "A documented organizer conflict override requires a reason of at least 10 characters");
    }
    const [plan] = await db.select().from(judgingAssignmentPlansTable).where(and(
      eq(judgingAssignmentPlansTable.eventId, eventId),
      eq(judgingAssignmentPlansTable.id, parsed.data.planId),
    )).limit(1);
    if (!plan) throw new HttpError(404, "Assignment plan not found");
    if (plan.status !== "DRAFT") throw new HttpError(409, "Assignments can only be added to a draft plan");
    const [project] = (await projectInputs()).filter((item) => item.id === parsed.data.submissionId);
    if (!project) throw new HttpError(404, "Eligible submission not found");
    const [profile] = await db.select().from(judgeProfilesTable).where(and(
      eq(judgeProfilesTable.eventId, eventId),
      eq(judgeProfilesTable.id, parsed.data.judgeProfileId),
      eq(judgeProfilesTable.active, true),
    )).limit(1);
    if (!profile) throw new HttpError(404, "Active judge profile not found");
    const teamMemberships = await db.select({ teamId: teamMembersTable.teamId }).from(teamMembersTable).where(and(
      eq(teamMembersTable.eventId, eventId),
      eq(teamMembersTable.userId, profile.userId),
      eq(teamMembersTable.active, true),
    )).limit(1);
    const conflict = hasConflict({
      id: profile.id,
      organization: profile.organization,
      expertise: profile.expertise,
      tracks: profile.tracks,
      conflictOrganizations: profile.conflictOrganizations,
      conflictTeamsProjects: profile.conflictTeamsProjects,
      ownTeamIds: teamMemberships.map(({ teamId }) => teamId),
      declared: profile.conflictDeclared,
      active: profile.active,
    }, project);
    if (conflict.conflict && !canOverride) {
      throw new HttpError(409, `Judge cannot be assigned because of a conflict: ${conflict.reason}`);
    }
    const [existing] = await db.select({ id: judgingAssignmentsTable.id }).from(judgingAssignmentsTable).where(and(
      eq(judgingAssignmentsTable.eventId, eventId),
      eq(judgingAssignmentsTable.submissionId, parsed.data.submissionId),
      eq(judgingAssignmentsTable.judgeProfileId, parsed.data.judgeProfileId),
    )).limit(1);
    if (existing) throw new HttpError(409, "This judge is already assigned to this submission");
    const [assignment] = await db.insert(judgingAssignmentsTable).values({
      id: randomUUID(),
      eventId,
      planId: plan.id,
      submissionId: project.id,
      judgeProfileId: profile.id,
      matchScore: 0,
      matchReasons: ["Manually assigned by organizer"],
      conflictReason: conflict.conflict ? `Organizer override: ${overrideReason}` : null,
    }).returning();
    await writeAudit(dbUser!.id, conflict.conflict ? "OVERRIDE_JUDGE_ASSIGNMENT" : "CREATE_JUDGE_ASSIGNMENT", "judging_assignment", assignment.id, {
      submissionId: assignment.submissionId,
      judgeProfileId: assignment.judgeProfileId,
      conflict: conflict.conflict,
      conflictReason: conflict.reason ?? null,
      overrideReason: overrideReason ?? null,
    });
    res.status(201).json(CreateAdminJudgingAssignmentResponse.parse(await assignmentSuggestion(assignment)));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/judges", async (_req, res, next) => {
  try { const profiles = await db.select().from(judgeProfilesTable).where(eq(judgeProfilesTable.eventId, eventId)).orderBy(asc(judgeProfilesTable.name)); res.json(ListAdminJudgesResponse.parse(profiles.map(profileResponse))); } catch (error) { next(error); }
});

adminRouter.post("/admin/judging/judges", async (req, res, next) => {
  try { res.status(201).json(CreateAdminJudgeResponse.parse(profileResponse(await saveAdminJudge(req, req.body)))); } catch (error) { next(error); }
});

adminRouter.patch("/admin/judging/judges/:id", async (req, res, next) => {
  try { const params = UpdateAdminJudgeParams.parse(req.params); res.json(UpdateAdminJudgeResponse.parse(profileResponse(await saveAdminJudge(req, req.body, params.id)))); } catch (error) { next(error); }
});

async function projectInputs() {
  const rows = await db.select({ submission: submissionsTable, team: teamsTable, track: tracksTable })
    .from(submissionsTable)
     .innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId)))
     .leftJoin(tracksTable, and(eq(tracksTable.id, submissionsTable.trackId), eq(tracksTable.eventId, submissionsTable.eventId)))
    .where(and(eq(submissionsTable.eventId, eventId), eq(submissionsTable.isPrimary, true), inArray(submissionsTable.status, ["VALID", "SUBMITTED", "LOCKED"])));
  return Promise.all(rows.map(async ({ submission, team, track }) => {
    const organizations = await db.select({ organization: usersTable.organization }).from(teamMembersTable).innerJoin(usersTable, eq(usersTable.id, teamMembersTable.userId)).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true)));
    return {
      id: submission.id,
      title: submission.projectTitle,
      repositoryUrl: submission.repositoryUrl,
      teamId: team.id,
      teamName: team.name,
      trackName: track?.name ?? null,
      trackSlug: track?.slug ?? null,
      technologies: submission.technologies,
      teamOrganizations: organizations.map(({ organization }) => organization ?? "").filter(Boolean),
    } satisfies AssignmentProject;
  }));
}

async function judgeCandidates() {
  const profiles = await db.select().from(judgeProfilesTable).where(and(eq(judgeProfilesTable.eventId, eventId), eq(judgeProfilesTable.active, true)));
  return Promise.all(profiles.map(async (profile) => {
    const teams = await db.select({ teamId: teamMembersTable.teamId }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, profile.userId), eq(teamMembersTable.active, true)));
    return {
      id: profile.id,
      organization: profile.organization,
      expertise: profile.expertise,
      tracks: profile.tracks,
      conflictOrganizations: profile.conflictOrganizations,
      conflictTeamsProjects: profile.conflictTeamsProjects,
      ownTeamIds: teams.map((team) => team.teamId),
      declared: profile.conflictDeclared,
      active: profile.active,
    } satisfies JudgeCandidate;
  }));
}

async function generatePlan(req: Parameters<Parameters<typeof adminRouter.post>[1]>[0]) {
  await assertJudgingOperation("JUDGING_SETUP");
  const { dbUser } = getAuthenticatedRequest(req);
  const parsed = GenerateAdminJudgingAssignmentsBody.safeParse(req.body ?? {});
  if (!parsed.success) throw new HttpError(400, parsed.error.message);
  const config = await configRow();
  const target = parsed.data.targetJudgesPerSubmission ?? config.judgesPerSubmission;
  if (!Number.isInteger(target) || target < 1 || target > 10) throw new HttpError(400, "Target judges per submission must be an integer from 1 to 10");
  const projects = await projectInputs();
  const judges = await judgeCandidates();
  const generated = generateAssignmentSuggestions(projects, judges, target);
  const existingAssignments = await db.select({
    submissionId: judgingAssignmentsTable.submissionId,
    judgeProfileId: judgingAssignmentsTable.judgeProfileId,
  }).from(judgingAssignmentsTable).where(and(
    eq(judgingAssignmentsTable.eventId, eventId),
    ne(judgingAssignmentsTable.status, "REVOKED"),
  ));
  const existingPairs = new Set(existingAssignments.map(({ submissionId, judgeProfileId }) => `${submissionId}:${judgeProfileId}`));
  const newSuggestions = generated.suggestions.filter((suggestion) => !existingPairs.has(`${suggestion.projectId}:${suggestion.judgeId}`));
  const [plan] = await db.insert(judgingAssignmentPlansTable).values({ id: randomUUID(), eventId, generatedByUserId: dbUser!.id, targetJudgesPerSubmission: target, notes: parsed.data.notes?.trim() ?? "" }).returning();
  for (const suggestion of newSuggestions) {
    await db.insert(judgingAssignmentsTable).values({ id: randomUUID(), eventId, planId: plan.id, submissionId: suggestion.projectId, judgeProfileId: suggestion.judgeId, matchScore: suggestion.matchScore, matchReasons: suggestion.matchReasons });
  }
  await writeAudit(dbUser!.id, "GENERATE_JUDGING_ASSIGNMENT_PLAN", "judging_assignment_plan", plan.id, { target, projectCount: projects.length, assignmentCount: newSuggestions.length, excludedCount: generated.excluded.length + generated.suggestions.length - newSuggestions.length });
  return planResponse(plan);
}

adminRouter.post("/admin/judging/assignments/generate", async (req, res, next) => {
  try { res.status(201).json(GenerateAdminJudgingAssignmentsResponse.parse(await generatePlan(req))); } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/assignments/plans", async (_req, res, next) => {
  try { const plans = await db.select().from(judgingAssignmentPlansTable).where(eq(judgingAssignmentPlansTable.eventId, eventId)).orderBy(desc(judgingAssignmentPlansTable.generatedAt)); res.json(ListAdminJudgingPlansResponse.parse(await Promise.all(plans.map(planResponse)))); } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/assignments/plans/:id", async (req, res, next) => {
  try { const params = GetAdminJudgingPlanParams.parse(req.params); const [plan] = await db.select().from(judgingAssignmentPlansTable).where(and(eq(judgingAssignmentPlansTable.id, params.id), eq(judgingAssignmentPlansTable.eventId, eventId))).limit(1); if (!plan) throw new HttpError(404, "Assignment plan not found"); res.json(GetAdminJudgingPlanResponse.parse(await planResponse(plan))); } catch (error) { next(error); }
});

adminRouter.post("/admin/judging/assignments/plans/:id/publish", async (req, res, next) => {
  try {
    await assertJudgingOperation("JUDGING_SETUP");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = PublishAdminJudgingPlanParams.parse(req.params);
    const [plan] = await db.select().from(judgingAssignmentPlansTable).where(and(eq(judgingAssignmentPlansTable.id, params.id), eq(judgingAssignmentPlansTable.eventId, eventId))).limit(1);
    if (!plan) throw new HttpError(404, "Assignment plan not found");
    if (plan.status !== "DRAFT") throw new HttpError(409, "Only a draft assignment plan can be published");
    const publishedPlans = await db.select({ id: judgingAssignmentPlansTable.id }).from(judgingAssignmentPlansTable).where(and(eq(judgingAssignmentPlansTable.eventId, eventId), eq(judgingAssignmentPlansTable.status, "PUBLISHED")));
    for (const publishedPlan of publishedPlans) {
      if (publishedPlan.id !== plan.id) {
        await db.update(judgingAssignmentPlansTable).set({ status: "ARCHIVED" }).where(eq(judgingAssignmentPlansTable.id, publishedPlan.id));
      }
    }
    const [published] = await db.update(judgingAssignmentPlansTable).set({ status: "PUBLISHED", reviewedByUserId: dbUser!.id, reviewedAt: new Date(), publishedAt: new Date() }).where(eq(judgingAssignmentPlansTable.id, plan.id)).returning();
    await writeAudit(dbUser!.id, "PUBLISH_JUDGING_ASSIGNMENT_PLAN", "judging_assignment_plan", plan.id, { assignmentCount: (await db.select().from(judgingAssignmentsTable).where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.planId, plan.id)))).length });
    res.json(PublishAdminJudgingPlanResponse.parse(await planResponse(published)));
    const assignments = await db.select({
      id: judgingAssignmentsTable.id,
      judgeEmail: usersTable.email,
      judgeName: usersTable.displayName,
      projectTitle: submissionsTable.projectTitle,
    }).from(judgingAssignmentsTable)
       .innerJoin(judgeProfilesTable, and(eq(judgeProfilesTable.id, judgingAssignmentsTable.judgeProfileId), eq(judgeProfilesTable.eventId, judgingAssignmentsTable.eventId)))
      .innerJoin(usersTable, eq(usersTable.id, judgeProfilesTable.userId))
       .innerJoin(submissionsTable, and(eq(submissionsTable.id, judgingAssignmentsTable.submissionId), eq(submissionsTable.eventId, judgingAssignmentsTable.eventId)))
       .where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentsTable.planId, plan.id)));
    await Promise.all(assignments.map((assignment) => queueEventEmail({
      eventId,
      template: "judge_assignment",
      to: assignment.judgeEmail,
      dedupeKey: `judge-assignment:${assignment.id}:${plan.id}`,
      context: { recipientName: assignment.judgeName, projectTitle: assignment.projectTitle, actionPath: "/judge" },
    })));
    await Promise.all(assignments.map(async (assignment) => {
      const [row] = await db
        .select({ judgeProfileId: judgingAssignmentsTable.judgeProfileId })
        .from(judgingAssignmentsTable)
        .where(and(
          eq(judgingAssignmentsTable.eventId, eventId),
          eq(judgingAssignmentsTable.id, assignment.id),
        ))
        .limit(1);
      if (!row) return;
      await notifyJudge(eventId, row.judgeProfileId, {
        type: "JUDGE_ASSIGNMENT",
        title: "New judging assignment",
        message: `You have been assigned ${assignment.projectTitle || "a project"} to review.`,
        actionUrl: "/judge",
        dedupeKey: `judge-assignment:${assignment.id}:${plan.id}`,
        metadata: { assignmentId: assignment.id, planId: plan.id },
      });
    }));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/progress", async (_req, res, next) => {
  try {
    const config = await configRow();
    const projects = await projectInputs();
     const assignments = await db.select().from(judgingAssignmentsTable).innerJoin(judgingAssignmentPlansTable, and(eq(judgingAssignmentPlansTable.id, judgingAssignmentsTable.planId), eq(judgingAssignmentPlansTable.eventId, judgingAssignmentsTable.eventId))).where(and(eq(judgingAssignmentsTable.eventId, eventId), eq(judgingAssignmentPlansTable.status, "PUBLISHED")));
    const assignmentIds = assignments.map(({ judging_assignments: assignment }) => assignment.id);
     const scores = assignmentIds.length ? await db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.eventId, eventId), inArray(judgingScoresTable.assignmentId, assignmentIds), eq(judgingScoresTable.status, "SUBMITTED"))) : [];
    res.json(GetAdminJudgingProgressResponse.parse({ projectCount: projects.length, assignmentCount: assignments.length, submittedScoreCount: scores.length, remainingScoreCount: Math.max(0, assignments.length - scores.length), conflictedAssignmentCount: assignments.filter(({ judging_assignments: assignment }) => assignment.status === "CONFLICT").length, targetJudgesPerSubmission: config.judgesPerSubmission }));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/analysis", async (_req, res, next) => {
  try {
    const config = await configRow();
     const submissions = await db.select({ submission: submissionsTable, team: teamsTable }).from(submissionsTable).innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId))).where(and(eq(submissionsTable.eventId, eventId), eq(submissionsTable.isPrimary, true), inArray(submissionsTable.status, ["VALID", "SUBMITTED", "LOCKED"])));
     const published = await db.select({ assignment: judgingAssignmentsTable }).from(judgingAssignmentsTable).innerJoin(judgingAssignmentPlansTable, and(eq(judgingAssignmentPlansTable.id, judgingAssignmentsTable.planId), eq(judgingAssignmentPlansTable.eventId, judgingAssignmentsTable.eventId))).where(and(eq(judgingAssignmentPlansTable.status, "PUBLISHED"), eq(judgingAssignmentsTable.eventId, eventId)));
    const output = [];
    for (const { submission, team } of submissions) {
      const assignments = published.filter(({ assignment }) => assignment.submissionId === submission.id).map(({ assignment }) => assignment);
       const scoreRows = assignments.length ? await db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.eventId, eventId), inArray(judgingScoresTable.assignmentId, assignments.map((assignment) => assignment.id)), eq(judgingScoresTable.status, "SUBMITTED"))) : [];
      const criteriaRows = scoreRows.length ? await db.select().from(judgingScoreCriteriaTable).where(inArray(judgingScoreCriteriaTable.scoreId, scoreRows.map((score) => score.id))) : [];
      const totals = scoreRows.map((score) => totalScore(criteriaRows.filter((criterion) => criterion.scoreId === score.id)));
      const totalStats = scoreAnalytics(totals, config.outlierThreshold);
      const criteria = RUBRIC.map((criterion) => {
        const values = scoreRows.map((score) => criteriaRows.find((row) => row.scoreId === score.id && row.criterionKey === criterion.key)?.score).filter((value): value is number => typeof value === "number");
        const stats = scoreAnalytics(values, config.outlierThreshold);
        return { key: criterion.key, label: criterion.label, maximum: criterion.maximum, scores: values.length, ...stats };
      });
      const outlierFlag = totalStats.outlierFlags.length > 0 || criteria.some((criterion) => criterion.outlierFlags.length > 0);
      output.push({ submissionId: submission.id, projectTitle: submission.projectTitle, teamName: team.name, scoreCount: scoreRows.length, total: { ...totalStats, scoreCount: totals.length }, criteria, outlierFlag, outlierExplanation: outlierFlag ? `One or more judge results differ by at least ${config.outlierThreshold} points from the relevant mean. Human review is recommended; no score was changed or disqualified.` : "No configured outlier threshold was crossed." });
    }
    res.json(GetAdminJudgingAnalysisResponse.parse(output));
  } catch (error) { next(error); }
});

adminRouter.post("/admin/judging/scores/:id/reopen", async (req, res, next) => {
  try {
    await assertJudgingOperation("JUDGING");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = ReopenAdminJudgeScoreParams.parse(req.params);
    const parsed = ReopenAdminJudgeScoreBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.reason.trim()) throw new HttpError(400, "A reopen reason is required");
    const [existing] = await db.select().from(judgingScoresTable).where(and(eq(judgingScoresTable.id, params.id), eq(judgingScoresTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Score not found");
    const { score, criteria } = await db.transaction(async (tx) => {
      const [score] = await tx.update(judgingScoresTable).set({ status: "REOPENED", lockedAt: null, reopenedAt: new Date(), updatedAt: new Date() }).where(and(
        eq(judgingScoresTable.id, existing.id),
        eq(judgingScoresTable.status, "SUBMITTED"),
      )).returning();
      if (!score) throw new HttpError(409, "This score was already reopened or changed");
      // A conflict is never cleared by reopening a score. The assignment must
      // remain unavailable until the organizer resolves that conflict.
      await tx.update(judgingAssignmentsTable).set({ status: "ASSIGNED", completedAt: null }).where(and(
        eq(judgingAssignmentsTable.id, existing.assignmentId),
        ne(judgingAssignmentsTable.status, "CONFLICT"),
      ));
      const criteria = await tx.select().from(judgingScoreCriteriaTable).where(eq(judgingScoreCriteriaTable.scoreId, score.id));
      return { score, criteria };
    });
    await writeAudit(dbUser!.id, "REOPEN_JUDGE_SCORE", "judging_score", score.id, { reason: parsed.data.reason.trim() });
    res.json(ReopenAdminJudgeScoreResponse.parse(scoreResponse(score, criteria)));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/finalists", async (_req, res, next) => {
  try {
    const submissions = await db.select({ id: submissionsTable.id }).from(submissionsTable).where(and(eq(submissionsTable.eventId, eventId), eq(submissionsTable.isPrimary, true), inArray(submissionsTable.status, ["VALID", "SUBMITTED", "LOCKED"])));
    await Promise.all(submissions.map(({ id }) => ensureReview(id)));
    const reviews = await db.select().from(judgingReviewsTable).where(eq(judgingReviewsTable.eventId, eventId)).orderBy(asc(judgingReviewsTable.status));
    res.json(ListAdminFinalistsResponse.parse(await Promise.all(reviews.map(finalistResponse))));
  } catch (error) { next(error); }
});

adminRouter.put("/admin/judging/finalists/:id", async (req, res, next) => {
  try {
    await assertJudgingOperation("FINALIST_SELECTION");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = UpdateAdminFinalistParams.parse(req.params);
    const parsed = UpdateAdminFinalistBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [submission] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.id, params.id), eq(submissionsTable.eventId, eventId), eq(submissionsTable.isPrimary, true))).limit(1);
    if (!submission) throw new HttpError(404, "Eligible submission not found");
    const review = await ensureReview(submission.id);
    const checklist = {
      submissionValid: parsed.data.submissionValid,
      repositoryAccessible: parsed.data.repositoryAccessible,
      eligibilityChecked: parsed.data.eligibilityChecked,
      conflictsResolved: parsed.data.conflictsResolved,
      scoringComplete: parsed.data.scoringComplete,
      manualReviewComplete: parsed.data.manualReviewComplete,
    };
    if (parsed.data.status === "WINNER" && !winnerChecklistComplete(checklist)) throw new HttpError(409, "Complete every organizer checklist item before confirming a winner");
     const [updated] = await db.update(judgingReviewsTable).set({ ...checklist, status: parsed.data.status, reviewerNotes: parsed.data.reviewerNotes.trim(), reviewedByUserId: dbUser!.id, winnerConfirmedAt: parsed.data.status === "WINNER" ? new Date() : review.winnerConfirmedAt, updatedAt: new Date() }).where(and(eq(judgingReviewsTable.eventId, eventId), eq(judgingReviewsTable.id, review.id))).returning();
    await writeAudit(dbUser!.id, "UPDATE_FINALIST_REVIEW", "judging_review", review.id, { status: updated.status, checklist });
    res.json(UpdateAdminFinalistResponse.parse(await finalistResponse(updated)));
    if (["FINALIST", "WINNER", "NOT_SELECTED"].includes(updated.status) && updated.status !== review.status) {
      const [submissionWithTeam] = await db.select({ submission: submissionsTable, team: teamsTable })
        .from(submissionsTable)
        .innerJoin(teamsTable, eq(teamsTable.id, submissionsTable.teamId))
       .where(and(eq(submissionsTable.id, updated.submissionId), eq(submissionsTable.eventId, eventId)))
        .limit(1);
      if (submissionWithTeam) {
        void notifyTeamMembers(eventId, submissionWithTeam.team.id, {
          type: "RESULTS_PUBLISHED",
          title: "Project result published",
          message: `${submissionWithTeam.submission.projectTitle || "Your project"} was selected as ${updated.status === "WINNER" ? "a winner" : updated.status === "FINALIST" ? "a finalist" : "part of the published event results"}.`,
          actionUrl: `/projects/${updated.submissionId}`,
          dedupeKey: `project-result:${updated.id}:${updated.status}`,
          metadata: { submissionId: updated.submissionId, result: updated.status },
        });
        void queueTeamEmail({
          eventId,
          teamId: submissionWithTeam.team.id,
          template: "project_result",
          dedupeKey: `project-result:${updated.id}:${updated.status}`,
          context: {
            projectTitle: submissionWithTeam.submission.projectTitle,
            resultLabel: updated.status === "WINNER" ? "a winner" : updated.status === "FINALIST" ? "a finalist" : "the published event results",
            actionPath: `/projects/${updated.submissionId}`,
          },
        });
      }
    }
  } catch (error) { next(error); }
});

adminRouter.get("/admin/judging/awards", async (_req, res, next) => {
  try { const awards = await db.select().from(judgingAwardsTable).where(eq(judgingAwardsTable.eventId, eventId)).orderBy(desc(judgingAwardsTable.createdAt)); res.json(ListAdminJudgingAwardsResponse.parse(await Promise.all(awards.map(awardResponse)))); } catch (error) { next(error); }
});

adminRouter.post("/admin/judging/awards", async (req, res, next) => {
  try {
    await assertJudgingOperation("AWARD_DRAFT");
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateAdminJudgingAwardBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [submission] = await db.select().from(submissionsTable).where(and(eq(submissionsTable.id, parsed.data.submissionId), eq(submissionsTable.eventId, eventId), eq(submissionsTable.trackId, parsed.data.trackId))).limit(1);
    if (!submission) throw new HttpError(400, "Submission does not belong to the selected track");
    const review = await ensureReview(submission.id);
    if (!["FINALIST", "WINNER"].includes(review.status)) throw new HttpError(409, "Only finalist or winner submissions can receive an award");
    const [award] = await db.insert(judgingAwardsTable).values({ id: randomUUID(), eventId, trackId: parsed.data.trackId, submissionId: parsed.data.submissionId, label: parsed.data.label.trim(), createdByUserId: dbUser!.id }).returning();
    await writeAudit(dbUser!.id, "AWARD_DRAFT", "judging_award", award.id, { after: { status: award.status }, trackId: award.trackId, submissionId: award.submissionId, label: award.label });
    res.status(201).json(CreateAdminJudgingAwardResponse.parse(await awardResponse(award)));
  } catch (error) { next(error); }
});

adminRouter.post("/admin/judging/awards/:id/confirm", async (req, res, next) => {
  try {
    await assertJudgingOperation("AWARD_PUBLICATION");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = ConfirmAdminJudgingAwardParams.parse(req.params);
    const [award] = await db.select().from(judgingAwardsTable).where(and(eq(judgingAwardsTable.id, params.id), eq(judgingAwardsTable.eventId, eventId))).limit(1);
    if (!award) throw new HttpError(404, "Award not found");
    if (award.status !== "DRAFT") throw new HttpError(409, "Only a draft award can be confirmed once");
     const [review] = await db.select().from(judgingReviewsTable).where(and(eq(judgingReviewsTable.eventId, award.eventId), eq(judgingReviewsTable.submissionId, award.submissionId))).limit(1);
    if (!review || review.status !== "WINNER" || !winnerChecklistComplete(review)) throw new HttpError(409, "Winner checklist must be complete before confirming an award");
     const [existingConfirmed] = await db.select({ id: judgingAwardsTable.id })
       .from(judgingAwardsTable)
       .where(and(
         eq(judgingAwardsTable.eventId, award.eventId),
         eq(judgingAwardsTable.trackId, award.trackId),
         eq(judgingAwardsTable.status, "CONFIRMED"),
         ne(judgingAwardsTable.id, award.id),
       ))
       .limit(1);
     if (existingConfirmed) throw new HttpError(409, "Only one confirmed award winner is allowed per track");
     const [confirmed] = await db.update(judgingAwardsTable).set({ status: "CONFIRMED", confirmedAt: new Date(), updatedAt: new Date() }).where(and(eq(judgingAwardsTable.eventId, eventId), eq(judgingAwardsTable.id, award.id))).returning();
    await writeAudit(dbUser!.id, "AWARD_PUBLICATION", "judging_award", award.id, { before: { status: award.status }, after: { status: confirmed.status }, submissionId: award.submissionId, trackId: award.trackId });
    res.json(ConfirmAdminJudgingAwardResponse.parse(await awardResponse(confirmed)));
    const [submissionWithTeam] = await db.select({ submission: submissionsTable, team: teamsTable })
      .from(submissionsTable)
       .innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId)))
       .where(and(eq(submissionsTable.id, award.submissionId), eq(submissionsTable.eventId, eventId)))
      .limit(1);
    if (submissionWithTeam) {
       void notifyTeamMembers(eventId, submissionWithTeam.team.id, {
         type: "RESULTS_PUBLISHED",
         title: "Award confirmed",
         message: `${submissionWithTeam.submission.projectTitle || "Your project"} received a confirmed award.`,
         actionUrl: `/projects/${award.submissionId}`,
         dedupeKey: `project-result-award:${award.id}`,
         metadata: { submissionId: award.submissionId, awardId: award.id },
       });
      void queueTeamEmail({
        eventId,
        teamId: submissionWithTeam.team.id,
        template: "project_result",
        dedupeKey: `project-result-award:${award.id}`,
        context: { projectTitle: submissionWithTeam.submission.projectTitle, resultLabel: award.label, actionPath: `/projects/${award.submissionId}` },
      });
    }
  } catch (error) { next(error); }
});

router.use(judgeRouter);
router.use(adminRouter);

export default router;