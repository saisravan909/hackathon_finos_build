import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  AdminMentor,
  AdminResource,
  AssignMentorRequestResponse,
  CreateMentorProfileResponse,
  CreateOnboardingItemResponse,
  CreateResourceResponse,
  GetMentorDashboardResponse,
  GetMyMentorProfileResponse,
  GetMyOnboardingResponse,
  ListAdminMentorRequestsResponse,
  ListAdminMentorsResponse,
  ListAdminResourcesResponse,
  ListOnboardingItemsResponse,
  ListMyMentorRequestsResponse,
  MentorRequest,
  UpdateMentorRequestStatusResponse,
  UpdateMyMentorProfileResponse,
  UpdateMyMentorRequestResponse,
  UpdateMyOnboardingItemResponse,
  UpdateOnboardingItemResponse,
  UpdateResourceResponse,
  ArchiveResourceResponse,
  CreateMentorRequestResponse,
  CreateMentorRequestBody,
  CreateMentorProfileBody,
  UpdateMentorProfileBody,
  AssignMentorRequestBody,
  CreateResourceBody,
  UpdateResourceBody,
  ArchiveResourceBody,
  CreateOnboardingItemBody,
  UpdateOnboardingItemBody,
  UpdateMyOnboardingItemBody,
  UpdateMyMentorRequestBody,
  UpdateMentorRequestStatusBody,
} from "@workspace/api-zod";
import {
  auditLogsTable,
  challengesTable,
  db,
  eventsTable,
  mentorProfilesTable,
  mentorRequestsTable,
  onboardingChecklistCompletionsTable,
  onboardingChecklistItemsTable,
  resourcesTable,
  teamMembersTable,
  teamsTable,
  userRolesTable,
  usersTable,
} from "@workspace/db";
import { requireAuth, requireRole, getAuthenticatedRequest } from "../middlewares/auth";
import { sanitizeAuditChanges } from "../lib/security";
import { queueEventEmail } from "../lib/email";
import { assertMentorStatusTransition, onboardingPercentage, publicMentorFields } from "./mentoring-rules";
import { configuredEventId } from "../lib/event-context";
import { eventOperationError } from "./event-rules";
import { createNotification, notifyUser } from "../lib/notifications";

const router: IRouter = Router();
const eventId = configuredEventId();

export const expertiseCategories = [
  "FINOS Project", "Financial Domain", "Architecture", "Agentic AI",
  "AI Governance", "Cloud", "Security", "Compliance", "Open Source",
  "DevOps", "Platform Engineering", "Data", "UI/UX",
] as const;

export const resourceCategories = [
  "Getting Started", "FINOS", "Agentic AI", "AIGF", "CALM", "CCC",
  "Fluxnova", "FDC3", "CDM", "HPC", "GitHub", "Open Source Contribution",
  "Security", "Demo Guidance",
] as const;

const defaultChecklist = [
  { key: "complete-profile", label: "Complete your profile", description: "Add your role, skills, timezone, and participation preferences.", href: "/dashboard", sortOrder: 1 },
  { key: "join-team", label: "Join or create a team", description: "Form a team with the technical and domain skills to build together.", href: "/dashboard", sortOrder: 2 },
  { key: "choose-challenge", label: "Choose a challenge", description: "Review the published challenge briefs and select a direction.", href: "/challenges", sortOrder: 3 },
  { key: "read-rules", label: "Read the rules", description: "Understand participation, conduct, privacy, and AI usage expectations.", href: "/policies/code-of-conduct", sortOrder: 4 },
  { key: "review-resources", label: "Review challenge resources", description: "Bookmark the documentation and starter material for your challenge.", href: "/resources", sortOrder: 5 },
  { key: "setup-github", label: "Set up GitHub", description: "Confirm your GitHub identity and repository access before the event.", href: "/dashboard", sortOrder: 6 },
  { key: "contribution-guidance", label: "Review contribution guidance", description: "Learn how to make reproducible, useful open-source contributions.", href: "/resources?category=Open%20Source%20Contribution", sortOrder: 7 },
  { key: "attend-onboarding", label: "Attend onboarding", description: "Join the pre-event onboarding session and bring your questions.", href: "/schedule", sortOrder: 8 },
  { key: "validate-environment", label: "Validate your environment", description: "Run the starter project and confirm your local setup is ready.", href: "/resources?category=Getting%20Started", sortOrder: 9 },
];

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

function iso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

function trimRequired(value: string, label: string) {
  const trimmed = value.trim();
  if (!trimmed) throw new HttpError(400, `${label} is required`);
  return trimmed;
}

async function assertMentoringLifecycle() {
  const [event] = await db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1);
  const message = eventOperationError("MENTORING", event?.state ?? "");
  if (message) throw new HttpError(409, message);
}

function mentorPublicResponse(profile: typeof mentorProfilesTable.$inferSelect) {
  return publicMentorFields(profile);
}

function mentorAdminResponse(profile: typeof mentorProfilesTable.$inferSelect): AdminMentor {
  return {
    ...mentorPublicResponse(profile),
    userId: profile.userId,
    canViewOpenQueue: profile.canViewOpenQueue,
    isPublished: profile.isPublished,
  };
}

async function mentorProfileForUser(userId: string) {
  const [profile] = await db.select().from(mentorProfilesTable).where(and(eq(mentorProfilesTable.eventId, eventId), eq(mentorProfilesTable.userId, userId))).limit(1);
  return profile;
}

async function requestResponse(request: typeof mentorRequestsTable.$inferSelect): Promise<MentorRequest> {
  const [[requester], [team], [challenge], [mentor]] = await Promise.all([
    db.select({ displayName: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, request.requesterUserId)).limit(1),
    db.select({ name: teamsTable.name }).from(teamsTable).where(and(eq(teamsTable.id, request.teamId), eq(teamsTable.eventId, request.eventId))).limit(1),
    request.challengeId ? db.select({ title: challengesTable.title }).from(challengesTable).where(and(eq(challengesTable.id, request.challengeId), eq(challengesTable.eventId, request.eventId))).limit(1) : Promise.resolve([]),
    request.assignedMentorId ? db.select({ name: mentorProfilesTable.name }).from(mentorProfilesTable).where(and(eq(mentorProfilesTable.id, request.assignedMentorId), eq(mentorProfilesTable.eventId, request.eventId))).limit(1) : Promise.resolve([]),
  ]);
  return {
    id: request.id,
    requesterUserId: request.requesterUserId,
    requesterName: requester?.displayName ?? "Participant",
    teamId: request.teamId,
    teamName: team?.name ?? "Team",
    challengeId: request.challengeId,
    challengeTitle: challenge?.title ?? null,
    assignedMentorId: request.assignedMentorId,
    assignedMentorName: mentor?.name ?? null,
    category: request.category,
    shortSummary: request.shortSummary,
    detailedQuestion: request.detailedQuestion,
    repositoryUrl: request.repositoryUrl,
    relevantIssueError: request.relevantIssueError,
    urgency: request.urgency,
    status: request.status,
    createdAt: request.createdAt.toISOString(),
    assignedAt: iso(request.assignedAt),
    firstResponseAt: iso(request.firstResponseAt),
    resolvedAt: iso(request.resolvedAt),
    updatedAt: request.updatedAt.toISOString(),
  };
}

async function requestsResponse(requests: Array<typeof mentorRequestsTable.$inferSelect>) {
  return Promise.all(requests.map(requestResponse));
}

async function ensureChecklistItems() {
  const existing = await db.select().from(onboardingChecklistItemsTable).where(eq(onboardingChecklistItemsTable.eventId, eventId));
  if (existing.length > 0) return existing;
  await db.insert(onboardingChecklistItemsTable).values(defaultChecklist.map((item) => ({ id: `${eventId}:${item.key}`, eventId, ...item, required: true, active: true }))).onConflictDoNothing();
  return db.select().from(onboardingChecklistItemsTable).where(eq(onboardingChecklistItemsTable.eventId, eventId));
}

export async function getOnboardingChecklist(userId: string) {
  const items = (await ensureChecklistItems()).filter((item) => item.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const completions = items.length === 0 ? [] : await db.select().from(onboardingChecklistCompletionsTable).where(and(eq(onboardingChecklistCompletionsTable.eventId, eventId), eq(onboardingChecklistCompletionsTable.userId, userId), inArray(onboardingChecklistCompletionsTable.itemId, items.map((item) => item.id))));
  const completionIds = new Set(completions.map((completion) => completion.itemId));
  const responseItems = items.map((item) => ({ id: item.id, key: item.key, label: item.label, description: item.description, href: item.href, sortOrder: item.sortOrder, required: item.required, active: item.active, completed: completionIds.has(item.id) }));
  const completedCount = responseItems.filter((item) => item.completed).length;
  return { items: responseItems, completedCount, totalCount: responseItems.length, completionPercentage: onboardingPercentage(completedCount, responseItems.length) };
}

export async function getMyMentorRequests(userId: string) {
  const requests = await db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.eventId, eventId), eq(mentorRequestsTable.requesterUserId, userId))).orderBy(desc(mentorRequestsTable.createdAt));
  return requestsResponse(requests);
}

router.use(requireAuth);

router.get("/me/mentor-requests", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    res.json(ListMyMentorRequestsResponse.parse(await getMyMentorRequests(dbUser!.id)));
  } catch (error) { next(error); }
});

router.post("/me/mentor-requests", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateMentorRequestBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const team = await db.select({ team: teamsTable, membership: teamMembersTable }).from(teamMembersTable).innerJoin(teamsTable, and(eq(teamsTable.id, teamMembersTable.teamId), eq(teamsTable.eventId, teamMembersTable.eventId))).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.teamId, parsed.data.teamId), eq(teamMembersTable.active, true), eq(teamsTable.eventId, eventId))).limit(1);
    if (!team[0]) throw new HttpError(403, "You can only request help for your active team");
    const [openRequest] = await db.select({ id: mentorRequestsTable.id })
      .from(mentorRequestsTable)
      .where(and(
        eq(mentorRequestsTable.eventId, eventId),
        eq(mentorRequestsTable.teamId, parsed.data.teamId),
        eq(mentorRequestsTable.status, "OPEN"),
      ))
      .limit(1);
    if (openRequest) throw new HttpError(409, "Your team already has an open mentor request");
    if (parsed.data.challengeId) {
      const [challenge] = await db.select({ id: challengesTable.id }).from(challengesTable).where(and(eq(challengesTable.id, parsed.data.challengeId), eq(challengesTable.eventId, eventId), eq(challengesTable.status, "PUBLISHED"))).limit(1);
      if (!challenge) throw new HttpError(400, "Selected challenge is not published or was not found");
    }
    const [request] = await db.insert(mentorRequestsTable).values({
      id: randomUUID(), eventId, requesterUserId: dbUser!.id, teamId: parsed.data.teamId, challengeId: parsed.data.challengeId ?? null,
      category: trimRequired(parsed.data.category, "Category"), shortSummary: trimRequired(parsed.data.shortSummary, "Short summary"),
      detailedQuestion: trimRequired(parsed.data.detailedQuestion, "Detailed question"), repositoryUrl: parsed.data.repositoryUrl?.trim() || null,
      relevantIssueError: parsed.data.relevantIssueError?.trim() || null, urgency: parsed.data.urgency, status: "OPEN",
    }).returning();
    await writeAudit(dbUser!.id, "CREATE_MENTOR_REQUEST", "mentor_request", request.id, { after: { status: request.status, teamId: request.teamId } });
    res.status(201).json(CreateMentorRequestResponse.parse(await requestResponse(request)));
  } catch (error) { next(error); }
});

router.patch("/me/mentor-requests/:id", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateMyMentorRequestBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [request] = await db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.id, req.params.id), eq(mentorRequestsTable.requesterUserId, dbUser!.id), eq(mentorRequestsTable.eventId, eventId))).limit(1);
    if (!request) throw new HttpError(404, "Mentor request not found");
    try { assertMentorStatusTransition(request.status, parsed.data.status); } catch (error) { throw new HttpError(409, (error as Error).message); }
    const [updated] = await db.update(mentorRequestsTable).set({ status: parsed.data.status, updatedAt: new Date() }).where(eq(mentorRequestsTable.id, request.id)).returning();
    await writeAudit(dbUser!.id, "UPDATE_MENTOR_REQUEST", "mentor_request", updated.id, { before: { status: request.status }, after: { status: updated.status } });
    res.json(UpdateMyMentorRequestResponse.parse(await requestResponse(updated)));
    if (request.assignedMentorId) {
      const [mentor] = await db.select({ userId: mentorProfilesTable.userId }).from(mentorProfilesTable).where(and(eq(mentorProfilesTable.id, request.assignedMentorId), eq(mentorProfilesTable.eventId, eventId))).limit(1);
      if (mentor) {
        void notifyUser(eventId, mentor.userId, {
          type: "MENTOR_REQUEST_UPDATED",
          title: "Mentor request updated",
          message: `A participant updated the request to ${updated.status.toLowerCase().replaceAll("_", " ")}.`,
          actionUrl: "/mentor-dashboard",
          dedupeKey: `mentor-request-updated:${updated.id}:${updated.status}:${updated.updatedAt.toISOString()}`,
          metadata: { mentorRequestId: updated.id, status: updated.status },
        });
      }
    }
  } catch (error) { next(error); }
});

router.get("/me/onboarding", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    res.json(GetMyOnboardingResponse.parse(await getOnboardingChecklist(dbUser!.id)));
  } catch (error) { next(error); }
});

router.patch("/me/onboarding/:itemId", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateMyOnboardingItemBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [item] = await db.select().from(onboardingChecklistItemsTable).where(and(eq(onboardingChecklistItemsTable.id, req.params.itemId), eq(onboardingChecklistItemsTable.eventId, eventId), eq(onboardingChecklistItemsTable.active, true))).limit(1);
    if (!item) throw new HttpError(404, "Onboarding item not found");
     if (parsed.data.completed) {
      await db.insert(onboardingChecklistCompletionsTable).values({ id: randomUUID(), eventId, itemId: item.id, userId: dbUser!.id }).onConflictDoNothing();
    } else {
       await db.delete(onboardingChecklistCompletionsTable).where(and(eq(onboardingChecklistCompletionsTable.eventId, eventId), eq(onboardingChecklistCompletionsTable.itemId, item.id), eq(onboardingChecklistCompletionsTable.userId, dbUser!.id)));
    }
    await writeAudit(dbUser!.id, parsed.data.completed ? "COMPLETE_ONBOARDING_ITEM" : "REOPEN_ONBOARDING_ITEM", "onboarding_item", item.id, { completed: parsed.data.completed });
    res.json(UpdateMyOnboardingItemResponse.parse(await getOnboardingChecklist(dbUser!.id)));
  } catch (error) { next(error); }
});

const mentorRouter: IRouter = Router();
mentorRouter.use(requireRole("MENTOR"));

mentorRouter.get("/mentor/profile", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const profile = await mentorProfileForUser(dbUser!.id);
    res.json(GetMyMentorProfileResponse.parse(profile ? mentorAdminResponse(profile) : null));
  } catch (error) { next(error); }
});

mentorRouter.patch("/mentor/profile", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateMentorProfileBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const profile = await mentorProfileForUser(dbUser!.id);
    if (!profile) throw new HttpError(404, "Mentor profile not found; ask an organizer to create it");
    const [updated] = await db.update(mentorProfilesTable).set({ ...parsed.data, userId: profile.userId, canViewOpenQueue: profile.canViewOpenQueue, isPublished: profile.isPublished, updatedAt: new Date() }).where(eq(mentorProfilesTable.id, profile.id)).returning();
    res.json(UpdateMyMentorProfileResponse.parse(mentorAdminResponse(updated)));
  } catch (error) { next(error); }
});

mentorRouter.get("/mentor/dashboard", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const profile = await mentorProfileForUser(dbUser!.id);
    if (!profile) throw new HttpError(404, "Mentor profile not found");
    const assignedPromise = db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.eventId, eventId), eq(mentorRequestsTable.assignedMentorId, profile.id), inArray(mentorRequestsTable.status, ["ASSIGNED", "IN_PROGRESS"])));
    const openPromise = profile.canViewOpenQueue
      ? db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.eventId, eventId), eq(mentorRequestsTable.status, "OPEN")))
      : Promise.resolve([]);
    const resolvedPromise = db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.eventId, eventId), eq(mentorRequestsTable.assignedMentorId, profile.id), inArray(mentorRequestsTable.status, ["RESOLVED", "CANCELLED"])));
    const [assigned, open, resolved] = await Promise.all([assignedPromise, openPromise, resolvedPromise]);
    res.json(GetMentorDashboardResponse.parse({ profile: mentorAdminResponse(profile), assignedRequests: await requestsResponse(assigned), openRequests: await requestsResponse(open), resolvedRequests: await requestsResponse(resolved) }));
  } catch (error) { next(error); }
});

mentorRouter.patch("/mentor/requests/:id/status", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateMentorRequestStatusBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const profile = await mentorProfileForUser(dbUser!.id);
    if (!profile) throw new HttpError(404, "Mentor profile not found");
    const [request] = await db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.id, req.params.id), eq(mentorRequestsTable.assignedMentorId, profile.id), eq(mentorRequestsTable.eventId, eventId))).limit(1);
    if (!request) throw new HttpError(404, "Assigned mentor request not found");
    try { assertMentorStatusTransition(request.status, parsed.data.status); } catch (error) { throw new HttpError(409, (error as Error).message); }
    const now = new Date();
    const [updated] = await db.update(mentorRequestsTable).set({ status: parsed.data.status, firstResponseAt: parsed.data.status === "IN_PROGRESS" && !request.firstResponseAt ? now : request.firstResponseAt, resolvedAt: parsed.data.status === "RESOLVED" ? now : request.resolvedAt, updatedAt: now }).where(eq(mentorRequestsTable.id, request.id)).returning();
    await writeAudit(dbUser!.id, "UPDATE_MENTOR_REQUEST_STATUS", "mentor_request", updated.id, { before: { status: request.status }, after: { status: updated.status } });
    res.json(UpdateMentorRequestStatusResponse.parse(await requestResponse(updated)));
    void notifyUser(eventId, request.requesterUserId, {
      type: "MENTOR_REQUEST_UPDATED",
      title: "Mentor request updated",
      message: `Your mentor request is now ${updated.status.toLowerCase().replaceAll("_", " ")}.`,
      actionUrl: "/mentor-help",
      dedupeKey: `mentor-request-updated:${updated.id}:${updated.status}:${updated.updatedAt.toISOString()}`,
      metadata: { mentorRequestId: updated.id, status: updated.status },
    });
  } catch (error) { next(error); }
});

const adminRouter: IRouter = Router();
adminRouter.use(requireRole("ADMIN", "ORGANIZER"));

async function writeAudit(actorUserId: string, action: string, entityType: string, entityId: string, changes: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({ id: randomUUID(), eventId, action, entityType, entityId, actorUserId, changes: sanitizeAuditChanges(changes) });
}

adminRouter.get("/admin/mentors", async (_req, res, next) => {
  try {
    const profiles = await db.select().from(mentorProfilesTable).where(eq(mentorProfilesTable.eventId, eventId)).orderBy(asc(mentorProfilesTable.name));
    res.json(ListAdminMentorsResponse.parse(profiles.map(mentorAdminResponse)));
  } catch (error) { next(error); }
});

adminRouter.post("/admin/mentors", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateMentorProfileBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.userId) throw new HttpError(400, parsed.success ? "userId is required" : parsed.error.message);
    const mentorUserId = parsed.data.userId;
    const [user] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, mentorUserId)).limit(1);
    if (!user) throw new HttpError(400, "Mentor user was not found");
    const [profile] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(mentorProfilesTable).values({ id: randomUUID(), eventId, ...parsed.data, userId: mentorUserId }).returning();
      await tx.insert(userRolesTable).values({ userId: mentorUserId, role: "MENTOR" }).onConflictDoNothing();
      return [created];
    });
    await writeAudit(dbUser!.id, "CREATE_MENTOR_PROFILE", "mentor_profile", profile.id, { userId: profile.userId, isPublished: profile.isPublished });
    await writeAudit(dbUser!.id, "ROLE_CHANGE", "user_role", profile.userId, { role: "MENTOR", eventId });
    res.status(201).json(CreateMentorProfileResponse.parse(mentorAdminResponse(profile)));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/mentors/:id", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateMentorProfileBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [existing] = await db.select().from(mentorProfilesTable).where(and(eq(mentorProfilesTable.id, req.params.id), eq(mentorProfilesTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Mentor profile not found");
    const [updated] = await db.update(mentorProfilesTable).set({ ...parsed.data, userId: parsed.data.userId ?? existing.userId, updatedAt: new Date() }).where(eq(mentorProfilesTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, "UPDATE_MENTOR_PROFILE", "mentor_profile", existing.id, { contactVisibility: updated.contactVisibility, canViewOpenQueue: updated.canViewOpenQueue, isPublished: updated.isPublished });
    res.json(UpdateMyMentorProfileResponse.parse(mentorAdminResponse(updated)));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/mentor-requests", async (_req, res, next) => {
  try {
    const requests = await db.select().from(mentorRequestsTable).where(eq(mentorRequestsTable.eventId, eventId)).orderBy(desc(mentorRequestsTable.createdAt));
    res.json(ListAdminMentorRequestsResponse.parse(await requestsResponse(requests)));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/mentor-requests/:id/assignment", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = AssignMentorRequestBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [request] = await db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.id, req.params.id), eq(mentorRequestsTable.eventId, eventId))).limit(1);
    if (!request) throw new HttpError(404, "Mentor request not found");
    if (parsed.data.mentorId) {
       const [mentor] = await db.select().from(mentorProfilesTable).where(and(eq(mentorProfilesTable.id, parsed.data.mentorId), eq(mentorProfilesTable.eventId, eventId))).limit(1);
      if (!mentor) throw new HttpError(400, "Mentor profile not found");
    }
    const nextStatus = parsed.data.mentorId ? "ASSIGNED" : "OPEN";
    try { assertMentorStatusTransition(request.status, nextStatus); } catch (error) { throw new HttpError(409, (error as Error).message); }
    const [updated] = await db.update(mentorRequestsTable).set({ assignedMentorId: parsed.data.mentorId, assignedAt: parsed.data.mentorId ? new Date() : null, status: nextStatus, updatedAt: new Date() }).where(eq(mentorRequestsTable.id, request.id)).returning();
    await writeAudit(dbUser!.id, "ASSIGN_MENTOR_REQUEST", "mentor_request", request.id, { before: { mentorId: request.assignedMentorId, status: request.status }, after: { mentorId: parsed.data.mentorId, status: updated.status } });
    res.json(AssignMentorRequestResponse.parse(await requestResponse(updated)));
    if (parsed.data.mentorId && request.assignedMentorId !== parsed.data.mentorId) {
      const [[requester], [mentor], [team]] = await Promise.all([
        db.select({ email: usersTable.email, name: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, request.requesterUserId)).limit(1),
        db.select({ name: mentorProfilesTable.name }).from(mentorProfilesTable).where(and(eq(mentorProfilesTable.id, parsed.data.mentorId), eq(mentorProfilesTable.eventId, eventId))).limit(1),
        db.select({ name: teamsTable.name }).from(teamsTable).where(and(eq(teamsTable.id, request.teamId), eq(teamsTable.eventId, eventId))).limit(1),
      ]);
      if (requester) {
        void createNotification({
          eventId,
          recipientUserId: request.requesterUserId,
          type: "MENTOR_ASSIGNED",
          title: "A mentor has been assigned",
          message: `${mentor?.name ?? "A mentor"} is now assigned to your request.`,
          actionUrl: "/mentor-help",
          dedupeKey: `mentor-assigned:${request.id}:${parsed.data.mentorId}`,
          metadata: { mentorRequestId: request.id, mentorId: parsed.data.mentorId },
        });
        void queueEventEmail({
          eventId,
          template: "mentor_assigned",
          to: requester.email,
          dedupeKey: `mentor-assigned:${request.id}:${parsed.data.mentorId}`,
          context: { recipientName: requester.name, mentorName: mentor?.name, teamName: team?.name, actionPath: "/mentor-help" },
        });
      }
    }
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/mentor-requests/:id/status", async (req, res, next) => {
  try {
    await assertMentoringLifecycle();
    const parsed = UpdateMentorRequestStatusBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [request] = await db.select().from(mentorRequestsTable).where(and(eq(mentorRequestsTable.id, req.params.id), eq(mentorRequestsTable.eventId, eventId))).limit(1);
    if (!request) throw new HttpError(404, "Mentor request not found");
    try { assertMentorStatusTransition(request.status, parsed.data.status); } catch (error) { throw new HttpError(409, (error as Error).message); }
    const now = new Date();
    const [updated] = await db.update(mentorRequestsTable).set({ status: parsed.data.status, firstResponseAt: parsed.data.status === "IN_PROGRESS" && !request.firstResponseAt ? now : request.firstResponseAt, resolvedAt: parsed.data.status === "RESOLVED" ? now : request.resolvedAt, updatedAt: now }).where(eq(mentorRequestsTable.id, request.id)).returning();
    const { dbUser } = getAuthenticatedRequest(req);
    await writeAudit(dbUser!.id, "UPDATE_MENTOR_REQUEST_STATUS", "mentor_request", updated.id, { before: { status: request.status }, after: { status: updated.status } });
    res.json(UpdateMentorRequestStatusResponse.parse(await requestResponse(updated)));
    void notifyUser(eventId, request.requesterUserId, {
      type: "MENTOR_REQUEST_UPDATED",
      title: "Mentor request updated",
      message: `Your mentor request is now ${updated.status.toLowerCase().replaceAll("_", " ")}.`,
      actionUrl: "/mentor-help",
      dedupeKey: `mentor-request-updated:${updated.id}:${updated.status}:${updated.updatedAt.toISOString()}`,
      metadata: { mentorRequestId: updated.id, status: updated.status },
    });
  } catch (error) { next(error); }
});

function resourceAdminResponse(resource: typeof resourcesTable.$inferSelect): AdminResource {
  return {
    id: resource.id, title: resource.title, description: resource.description, url: resource.url, category: resource.category,
    trackSlug: null, challengeSlug: null, type: resource.type, featured: resource.featured,
    trackId: resource.trackId, challengeId: resource.challengeId, sortOrder: resource.sortOrder, isPublished: resource.isPublished, archivedAt: iso(resource.archivedAt),
  };
}

adminRouter.get("/admin/resources", async (_req, res, next) => {
  try {
    const resources = await db.select().from(resourcesTable).where(eq(resourcesTable.eventId, eventId)).orderBy(asc(resourcesTable.sortOrder), desc(resourcesTable.updatedAt));
    res.json(ListAdminResourcesResponse.parse(resources.map(resourceAdminResponse)));
  } catch (error) { next(error); }
});

adminRouter.post("/admin/resources", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateResourceBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [resource] = await db.insert(resourcesTable).values({ id: randomUUID(), eventId, ...parsed.data, trackId: parsed.data.trackId ?? null, challengeId: parsed.data.challengeId ?? null }).returning();
    await writeAudit(dbUser!.id, "CREATE_RESOURCE", "resource", resource.id, { category: resource.category, isPublished: resource.isPublished });
    res.status(201).json(CreateResourceResponse.parse(resourceAdminResponse(resource)));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/resources/:id", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateResourceBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [existing] = await db.select().from(resourcesTable).where(and(eq(resourcesTable.id, req.params.id), eq(resourcesTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Resource not found");
    const [resource] = await db.update(resourcesTable).set({ ...parsed.data, trackId: parsed.data.trackId ?? null, challengeId: parsed.data.challengeId ?? null, updatedAt: new Date(), archivedAt: parsed.data.isPublished ? null : existing.archivedAt }).where(eq(resourcesTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, "UPDATE_RESOURCE", "resource", resource.id, { category: resource.category, isPublished: resource.isPublished });
    res.json(UpdateResourceResponse.parse(resourceAdminResponse(resource)));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/resources/:id/archive", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = ArchiveResourceBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [existing] = await db.select().from(resourcesTable).where(and(eq(resourcesTable.id, req.params.id), eq(resourcesTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Resource not found");
    const [resource] = await db.update(resourcesTable).set({ archivedAt: parsed.data.archived ? new Date() : null, updatedAt: new Date() }).where(eq(resourcesTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, parsed.data.archived ? "ARCHIVE_RESOURCE" : "RESTORE_RESOURCE", "resource", resource.id, { archived: parsed.data.archived });
    res.json(ArchiveResourceResponse.parse(resourceAdminResponse(resource)));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/onboarding", async (_req, res, next) => {
  try {
    res.json(ListOnboardingItemsResponse.parse((await ensureChecklistItems()).sort((a, b) => a.sortOrder - b.sortOrder).map((item) => ({ ...item, href: item.href, completed: false }))));
  } catch (error) { next(error); }
});

adminRouter.post("/admin/onboarding", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateOnboardingItemBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [item] = await db.insert(onboardingChecklistItemsTable).values({ id: randomUUID(), eventId, ...parsed.data, href: parsed.data.href ?? null }).returning();
    await writeAudit(dbUser!.id, "CREATE_ONBOARDING_ITEM", "onboarding_item", item.id, { key: item.key });
    res.status(201).json(CreateOnboardingItemResponse.parse({ ...item, completed: false }));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/onboarding/:id", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = UpdateOnboardingItemBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [item] = await db.update(onboardingChecklistItemsTable).set({ ...parsed.data, href: parsed.data.href ?? null, updatedAt: new Date() }).where(and(eq(onboardingChecklistItemsTable.id, req.params.id), eq(onboardingChecklistItemsTable.eventId, eventId))).returning();
    if (!item) throw new HttpError(404, "Onboarding item not found");
    await writeAudit(dbUser!.id, "UPDATE_ONBOARDING_ITEM", "onboarding_item", item.id, { active: item.active, required: item.required });
    res.json(UpdateOnboardingItemResponse.parse({ ...item, completed: false }));
  } catch (error) { next(error); }
});

router.use(mentorRouter);
router.use(adminRouter);

export default router;