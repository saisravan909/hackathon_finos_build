import { and, asc, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  CreateAdminAnnouncementBody,
  CreateAdminAnnouncementResponse,
  CreateAdminContributionBody,
  CreateAdminContributionResponse,
  CreateAdminScheduleItemBody,
  CreateAdminScheduleItemResponse,
  DeleteAdminScheduleItemParams,
  ListAdminAnnouncementsResponse,
  ListAdminContributionsResponse,
  ListAdminScheduleResponse,
  UpdateAdminAnnouncementBody,
  UpdateAdminAnnouncementParams,
  UpdateAdminAnnouncementResponse,
  UpdateAdminContributionBody,
  UpdateAdminContributionParams,
  UpdateAdminContributionResponse,
  UpdateAdminScheduleItemBody,
  UpdateAdminScheduleItemParams,
  UpdateAdminScheduleItemResponse,
} from "@workspace/api-zod";
import {
  announcementsTable,
  auditLogsTable,
  contributionsTable,
  db,
  eventConfigsTable,
  eventsTable,
  scheduleItemsTable,
  submissionsTable,
  teamsTable,
  tracksTable,
} from "@workspace/db";
import { getAuthenticatedRequest, requireAuth, requireRole } from "../middlewares/auth";
import { sanitizeAuditChanges } from "../lib/security";
import { configuredEventId } from "../lib/event-context";
import { notifyEventParticipants, notifyTeamMembers } from "../lib/notifications";
import {
  announcementWindowError,
  eventOperationError,
  isAllowedAnnouncementStatusTransition,
  isAllowedContributionStatusTransition,
  isAllowedScheduleStatusTransition,
  scheduleTimingError,
} from "./event-rules";
import { isGitHubIssueOrPullUrl } from "./submission-rules";

const router: IRouter = Router();
const eventId = configuredEventId();
const organizerOnly = [requireAuth, requireRole("ORGANIZER", "ADMIN")];

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

async function assertContributionLifecycle() {
  const [event] = await db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1);
  const message = eventOperationError("CONTRIBUTION", event?.state ?? "");
  if (message) throw new HttpError(409, message);
}

async function writeAudit(actorUserId: string, action: string, entityType: string, entityId: string, changes: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({ id: randomUUID(), eventId, action, entityType, entityId, actorUserId, changes: sanitizeAuditChanges(changes) });
}

async function trackName(trackId: string | null | undefined) {
  if (!trackId) return null;
  const [track] = await db.select({ name: tracksTable.name }).from(tracksTable).where(and(eq(tracksTable.id, trackId), eq(tracksTable.eventId, eventId))).limit(1);
  return track?.name ?? null;
}

function scheduleResponse(item: typeof scheduleItemsTable.$inferSelect, name: string | null) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    startsAt: item.startsAt,
    endsAt: item.endsAt,
    timezone: item.timezone,
    location: item.location,
    room: item.room,
    type: item.type,
    trackId: item.trackId,
    trackName: name,
    speaker: item.speaker,
    livestreamUrl: item.livestreamUrl,
    status: item.status,
  };
}

async function getSchedule(id: string) {
  const [row] = await db.select().from(scheduleItemsTable).where(and(eq(scheduleItemsTable.id, id), eq(scheduleItemsTable.eventId, eventId))).limit(1);
  return row;
}

async function scheduleInputError(
  input: { startsAt: Date; endsAt: Date; timezone: string; trackId?: string | null; status: string },
  currentStatus?: string,
) {
  const timingError = scheduleTimingError(input.startsAt, input.endsAt, input.timezone);
  if (timingError) return timingError;
  if (currentStatus && !isAllowedScheduleStatusTransition(currentStatus, input.status)) {
    return `Invalid schedule status transition from ${currentStatus} to ${input.status}`;
  }
  if (input.trackId) {
    const [track] = await db.select({ id: tracksTable.id }).from(tracksTable).where(and(
      eq(tracksTable.id, input.trackId),
      eq(tracksTable.eventId, eventId),
    )).limit(1);
    if (!track) return "Schedule track must belong to this event";
  }
  return null;
}

function announcementInputError(
  input: { publishAt: Date; expiresAt?: Date | null; status: string },
  currentStatus?: string,
) {
  const windowError = announcementWindowError(input.publishAt, input.expiresAt ?? null);
  if (windowError) return windowError;
  if (currentStatus && !isAllowedAnnouncementStatusTransition(currentStatus, input.status)) {
    return `Invalid announcement status transition from ${currentStatus} to ${input.status}`;
  }
  return null;
}

async function contributionResponse(contribution: typeof contributionsTable.$inferSelect) {
  const [row] = await db
    .select({ projectTitle: submissionsTable.projectTitle, teamName: teamsTable.name, trackName: tracksTable.name })
    .from(submissionsTable)
    .innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId)))
    .leftJoin(tracksTable, and(eq(tracksTable.id, submissionsTable.trackId), eq(tracksTable.eventId, submissionsTable.eventId)))
    .where(and(eq(submissionsTable.id, contribution.submissionId), eq(submissionsTable.eventId, contribution.eventId)))
    .limit(1);
  return {
    submissionId: contribution.submissionId,
    disposition: contribution.disposition,
    status: contribution.status,
    checkpointPeriod: contribution.checkpointPeriod,
    owner: contribution.owner,
    targetProject: contribution.targetProject,
    githubIssueUrl: contribution.githubIssueUrl,
    githubPrUrl: contribution.githubPrUrl,
    milestone: contribution.milestone,
    notes: contribution.notes,
    checkpointDate: contribution.checkpointDate ? new Date(`${contribution.checkpointDate}T00:00:00.000Z`) : null,
    id: contribution.id,
    projectTitle: row?.projectTitle ?? "Unknown project",
    teamName: row?.teamName ?? "Unknown team",
    trackName: row?.trackName ?? null,
    updatedAt: contribution.updatedAt,
  };
}

function announcementResponse(item: typeof announcementsTable.$inferSelect) {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    publishAt: item.publishAt,
    expiresAt: item.expiresAt,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

router.get("/admin/schedule", ...organizerOnly, async (_req, res): Promise<void> => {
  const items = await db.select().from(scheduleItemsTable).where(eq(scheduleItemsTable.eventId, eventId)).orderBy(asc(scheduleItemsTable.startsAt));
  const names = new Map((await db.select({ id: tracksTable.id, name: tracksTable.name }).from(tracksTable).where(eq(tracksTable.eventId, eventId))).map((track) => [track.id, track.name]));
  res.json(ListAdminScheduleResponse.parse(items.map((item) => scheduleResponse(item, names.get(item.trackId ?? "") ?? null))));
});

router.post("/admin/schedule", ...organizerOnly, async (req, res): Promise<void> => {
  const parsed = CreateAdminScheduleItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const inputError = await scheduleInputError(parsed.data);
  if (inputError) { res.status(400).json({ error: inputError }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  const [created] = await db.insert(scheduleItemsTable).values({ id: randomUUID(), eventId, ...parsed.data }).returning();
  await writeAudit(dbUser!.id, "CREATE_SCHEDULE_ITEM", "schedule_item", created.id, { title: created.title, status: created.status });
  res.status(201).json(CreateAdminScheduleItemResponse.parse(scheduleResponse(created, await trackName(created.trackId))));
   if (created.status !== "CANCELLED") {
     void notifyEventParticipants(eventId, {
       type: "SCHEDULE_UPDATED",
       title: "Schedule update published",
       message: `${created.title} is now on the event schedule.`,
       actionUrl: "/schedule",
       dedupeKey: `schedule-created:${created.id}`,
       metadata: { scheduleItemId: created.id },
     });
   }
});

router.patch("/admin/schedule/:id", ...organizerOnly, async (req, res): Promise<void> => {
  const params = UpdateAdminScheduleItemParams.safeParse(req.params);
  const parsed = UpdateAdminScheduleItemBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid schedule item" }); return; }
  const existing = await getSchedule(params.data.id);
  if (!existing) { res.status(404).json({ error: "Schedule item not found" }); return; }
  const inputError = await scheduleInputError(parsed.data, existing.status);
  if (inputError) { res.status(inputError.startsWith("Invalid schedule status") ? 409 : 400).json({ error: inputError }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  const [updated] = await db.update(scheduleItemsTable).set(parsed.data).where(eq(scheduleItemsTable.id, existing.id)).returning();
  await writeAudit(dbUser!.id, "UPDATE_SCHEDULE_ITEM", "schedule_item", updated.id, { title: updated.title, status: updated.status });
  res.json(UpdateAdminScheduleItemResponse.parse(scheduleResponse(updated, await trackName(updated.trackId))));
   if (existing.status !== updated.status && updated.status !== "CANCELLED") {
     void notifyEventParticipants(eventId, {
       type: "SCHEDULE_UPDATED",
       title: "Schedule update published",
       message: `${updated.title} is now on the event schedule.`,
       actionUrl: "/schedule",
       dedupeKey: `schedule-status:${updated.id}:${updated.status}`,
       metadata: { scheduleItemId: updated.id },
     });
   }
});

router.delete("/admin/schedule/:id", ...organizerOnly, async (req, res): Promise<void> => {
  const params = DeleteAdminScheduleItemParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const existing = await getSchedule(params.data.id);
  if (!existing) { res.status(404).json({ error: "Schedule item not found" }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  await db.delete(scheduleItemsTable).where(eq(scheduleItemsTable.id, existing.id));
  await writeAudit(dbUser!.id, "DELETE_SCHEDULE_ITEM", "schedule_item", existing.id, { title: existing.title });
  res.status(204).send();
});

router.get("/admin/announcements", ...organizerOnly, async (_req, res): Promise<void> => {
  const items = await db.select().from(announcementsTable).where(eq(announcementsTable.eventId, eventId)).orderBy(desc(announcementsTable.publishAt));
  res.json(ListAdminAnnouncementsResponse.parse(items.map(announcementResponse)));
});

router.post("/admin/announcements", ...organizerOnly, async (req, res): Promise<void> => {
  const parsed = CreateAdminAnnouncementBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const inputError = announcementInputError(parsed.data);
  if (inputError) { res.status(400).json({ error: inputError }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  const [created] = await db.insert(announcementsTable).values({ id: randomUUID(), eventId, createdByUserId: dbUser!.id, ...parsed.data }).returning();
  await writeAudit(dbUser!.id, "CREATE_ANNOUNCEMENT", "announcement", created.id, { status: created.status, type: created.type });
  res.status(201).json(CreateAdminAnnouncementResponse.parse(announcementResponse(created)));
   if (created.status === "PUBLISHED") {
     void notifyEventParticipants(eventId, {
       type: "ANNOUNCEMENT_PUBLISHED",
       title: created.title,
       message: created.body,
       actionUrl: "/dashboard",
       dedupeKey: `announcement-published:${created.id}:${created.updatedAt.toISOString()}`,
       metadata: { announcementId: created.id, announcementType: created.type },
     });
   }
});

router.patch("/admin/announcements/:id", ...organizerOnly, async (req, res): Promise<void> => {
  const params = UpdateAdminAnnouncementParams.safeParse(req.params);
  const parsed = UpdateAdminAnnouncementBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid announcement" }); return; }
  const [existing] = await db.select().from(announcementsTable).where(and(eq(announcementsTable.id, params.data.id), eq(announcementsTable.eventId, eventId))).limit(1);
  if (!existing) { res.status(404).json({ error: "Announcement not found" }); return; }
  const inputError = announcementInputError(parsed.data, existing.status);
  if (inputError) { res.status(inputError.startsWith("Invalid announcement status") ? 409 : 400).json({ error: inputError }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  const [updated] = await db.update(announcementsTable).set(parsed.data).where(eq(announcementsTable.id, existing.id)).returning();
  await writeAudit(dbUser!.id, "UPDATE_ANNOUNCEMENT", "announcement", updated.id, { status: updated.status, type: updated.type });
  res.json(UpdateAdminAnnouncementResponse.parse(announcementResponse(updated)));
   if (existing.status !== updated.status && updated.status === "PUBLISHED") {
     void notifyEventParticipants(eventId, {
       type: "ANNOUNCEMENT_PUBLISHED",
       title: updated.title,
       message: updated.body,
       actionUrl: "/dashboard",
       dedupeKey: `announcement-published:${updated.id}:${updated.updatedAt.toISOString()}`,
       metadata: { announcementId: updated.id, announcementType: updated.type },
     });
   }
});

router.get("/admin/contributions", ...organizerOnly, async (_req, res): Promise<void> => {
  const items = await db.select().from(contributionsTable).where(eq(contributionsTable.eventId, eventId)).orderBy(desc(contributionsTable.updatedAt));
  res.json(ListAdminContributionsResponse.parse(await Promise.all(items.map(contributionResponse))));
});

router.post("/admin/contributions", ...organizerOnly, async (req, res): Promise<void> => {
  await assertContributionLifecycle();
  const parsed = CreateAdminContributionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  if (!isAllowedContributionStatusTransition("NOT_STARTED", parsed.data.status)) {
    throw new HttpError(409, `Invalid contribution status transition from NOT_STARTED to ${parsed.data.status}`);
  }
  if (!isGitHubIssueOrPullUrl(parsed.data.githubIssueUrl) || !isGitHubIssueOrPullUrl(parsed.data.githubPrUrl)) {
    throw new HttpError(400, "Contribution issue and PR links must be valid GitHub issue or pull request URLs");
  }
  const { dbUser } = getAuthenticatedRequest(req);
   const [submission] = await db.select({ id: submissionsTable.id, teamId: submissionsTable.teamId }).from(submissionsTable).where(and(eq(submissionsTable.id, parsed.data.submissionId), eq(submissionsTable.eventId, eventId))).limit(1);
  if (!submission) { res.status(404).json({ error: "Submission not found" }); return; }
  const contributionData = { ...parsed.data, checkpointDate: parsed.data.checkpointDate ? parsed.data.checkpointDate.toISOString().slice(0, 10) : null };
  const [created] = await db.insert(contributionsTable).values({ id: randomUUID(), eventId, updatedByUserId: dbUser!.id, ...contributionData }).returning();
  await writeAudit(dbUser!.id, "CREATE_CONTRIBUTION_CHECKPOINT", "contribution", created.id, { submissionId: created.submissionId, status: created.status });
  res.status(201).json(CreateAdminContributionResponse.parse(await contributionResponse(created)));
   void notifyTeamMembers(eventId, submission.teamId, {
     type: "CONTRIBUTION_CHECKPOINT",
     title: "Contribution checkpoint updated",
     message: `A contribution checkpoint for your project is now ${created.status.toLowerCase().replaceAll("_", " ")}.`,
     actionUrl: `/projects/${created.submissionId}`,
     dedupeKey: `contribution-checkpoint:${created.id}:${created.status}`,
     metadata: { contributionId: created.id, submissionId: created.submissionId, status: created.status },
   });
});

router.patch("/admin/contributions/:id", ...organizerOnly, async (req, res): Promise<void> => {
  await assertContributionLifecycle();
  const params = UpdateAdminContributionParams.safeParse(req.params);
  const parsed = UpdateAdminContributionBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid contribution checkpoint" }); return; }
  const [existing] = await db.select().from(contributionsTable).where(and(eq(contributionsTable.id, params.data.id), eq(contributionsTable.eventId, eventId))).limit(1);
  if (!existing) { res.status(404).json({ error: "Contribution checkpoint not found" }); return; }
  const { dbUser } = getAuthenticatedRequest(req);
  if (!isAllowedContributionStatusTransition(existing.status, parsed.data.status)) {
    throw new HttpError(409, `Invalid contribution status transition from ${existing.status} to ${parsed.data.status}`);
  }
  if (!isGitHubIssueOrPullUrl(parsed.data.githubIssueUrl) || !isGitHubIssueOrPullUrl(parsed.data.githubPrUrl)) {
    throw new HttpError(400, "Contribution issue and PR links must be valid GitHub issue or pull request URLs");
  }
   const [submission] = await db.select({ id: submissionsTable.id, teamId: submissionsTable.teamId }).from(submissionsTable).where(and(eq(submissionsTable.id, parsed.data.submissionId), eq(submissionsTable.eventId, eventId))).limit(1);
  if (!submission) throw new HttpError(400, "Contribution submission must belong to this event");
  const contributionData = { ...parsed.data, checkpointDate: parsed.data.checkpointDate ? parsed.data.checkpointDate.toISOString().slice(0, 10) : null };
  const [updated] = await db.update(contributionsTable).set({ ...contributionData, updatedByUserId: dbUser!.id }).where(eq(contributionsTable.id, existing.id)).returning();
  await writeAudit(dbUser!.id, existing.status === updated.status ? "UPDATE_CONTRIBUTION_CHECKPOINT" : "CONTRIBUTION_STATUS_OVERRIDE", "contribution", updated.id, { before: { submissionId: existing.submissionId, status: existing.status }, after: { submissionId: updated.submissionId, status: updated.status } });
  res.json(UpdateAdminContributionResponse.parse(await contributionResponse(updated)));
   void notifyTeamMembers(eventId, submission.teamId, {
     type: "CONTRIBUTION_CHECKPOINT",
     title: "Contribution checkpoint updated",
     message: `A contribution checkpoint for your project is now ${updated.status.toLowerCase().replaceAll("_", " ")}.`,
     actionUrl: `/projects/${updated.submissionId}`,
     dedupeKey: `contribution-checkpoint:${updated.id}:${updated.status}:${updated.updatedAt.toISOString()}`,
     metadata: { contributionId: updated.id, submissionId: updated.submissionId, status: updated.status },
   });
});

export default router;