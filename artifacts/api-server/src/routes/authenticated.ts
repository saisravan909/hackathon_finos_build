import { and, asc, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  GetAdminEventConfigResponse,
  GetAdminOverviewResponse,
  GetCurrentUserResponse,
  GetMyNotificationsResponse,
  GetMyRegistrationResponse,
  GetParticipantDashboardResponse,
  ListAdminAuditLogResponse,
  ListAdminRegistrationsResponse,
  ListAdminUsersResponse,
  UpdateAdminEventConfigBody,
  UpdateMyProfileBody,
  UpdateMyRegistrationBody,
  UpdateMyProfileResponse,
  UpdateMyRegistrationResponse,
  MarkAllNotificationsReadResponse,
  MarkNotificationReadResponse,
} from "@workspace/api-zod";
import {
  auditLogsTable,
  db,
  eventConfigsTable,
  eventsTable,
  registrationsTable,
  teamMembersTable,
  teamsTable,
  challengesTable,
  userRolesTable,
  usersTable,
  notificationsTable,
} from "@workspace/db";
import { requireAuth, requireRole, getAuthenticatedRequest } from "../middlewares/auth";
import { configuredEventId } from "../lib/event-context";
import { queueEventEmail } from "../lib/email";
import { sanitizeAuditChanges } from "../lib/security";
import { getMyMentorRequests, getOnboardingChecklist } from "./mentoring";
import { getSubmissionStatusForUser } from "./submissions";
import {
  listUserNotifications,
  notificationResponse,
} from "../lib/notifications";
import { createNotification } from "../lib/notifications";
import { boundedNotificationPage } from "../lib/notification-rules";
import {
  effectiveEventAvailability,
  eventAvailabilityError,
  eventOperationError,
  isAllowedRegistrationStatusTransition,
  registrationTransitionError,
  requiresRegistrationDecisionReason,
  transitionError,
} from "./event-rules";

const router: IRouter = Router();
const eventId = configuredEventId();
const policyVersion = "2026-08-28";

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}
const requiredPolicyKeys = [
  "codeOfConduct",
  "participation",
  "aiUsage",
  "privacy",
] as const;

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

async function rolesForUser(userId: string): Promise<string[]> {
  const rows = await db
    .select({ role: userRolesTable.role })
    .from(userRolesTable)
    .where(eq(userRolesTable.userId, userId));
  return rows.map((row) => row.role);
}

async function registrationForUser(userId: string) {
  const [registration] = await db
    .select()
    .from(registrationsTable)
    .where(
      and(
        eq(registrationsTable.userId, userId),
        eq(registrationsTable.eventId, eventId),
      ),
    )
    .limit(1);
  return registration;
}

function toUserResponse(
  user: typeof usersTable.$inferSelect,
  roles: string[],
  registrationStatus = "NOT_STARTED",
) {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    githubUsername: user.githubUsername,
    organization: user.organization,
    roleDescription: user.roleDescription,
    technicalSkills: user.technicalSkills,
    domainSkills: user.domainSkills,
    finosFamiliarity: user.finosFamiliarity,
    preferredTracks: user.preferredTracks,
    participationMode: user.participationMode,
    timezone: user.timezone,
    teamStatus: user.teamStatus,
    roles,
    registrationStatus,
  };
}

function toRegistrationResponse(
  registration: typeof registrationsTable.$inferSelect,
) {
  return {
    id: registration.id,
    status: registration.status,
    name: registration.name,
    email: registration.email,
    organization: registration.organization,
    role: registration.role,
    githubUsername: registration.githubUsername,
    skills: registration.skills,
    areasOfInterest: registration.areasOfInterest,
    preferredTracks: registration.preferredTracks,
    teamStatus: registration.teamStatus,
    attendanceMode: registration.attendanceMode,
    accessibilityNotes: registration.accessibilityNotes,
    policyVersion: registration.policyVersion,
    policiesAcceptedAt: iso(registration.policiesAcceptedAt),
    policyAcknowledgements: registration.policyAcknowledgements,
    submittedAt: iso(registration.submittedAt),
    decisionAt: iso(registration.decisionAt),
    decisionByUserId: registration.decisionByUserId,
    decisionReason: registration.decisionReason,
    updatedAt: registration.updatedAt.toISOString(),
  };
}

async function getAdminEventConfig() {
  const [[event], [config]] = await Promise.all([
    db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
    db
      .select()
      .from(eventConfigsTable)
      .where(eq(eventConfigsTable.eventId, eventId))
      .limit(1),
  ]);
  if (!event || !config) return null;
  const availability = effectiveEventAvailability(event.state, config);
  return {
    id: event.id,
    name: event.name,
    tagline: event.tagline,
    startsAt: iso(event.startsAt),
    endsAt: iso(event.endsAt),
    timezone: event.timezone,
    location: event.location,
    format: event.format,
    ...availability,
    state: event.state,
    brandMode: config.brandMode,
    independenceNotice: config.independenceNotice,
    branding: config.branding,
    supportContact: config.supportContact,
    socialLinks: config.socialLinks,
     defaultTeamMaxMembers: config.defaultTeamMaxMembers,
     minimumTeamMembers: config.minimumTeamMembers,
  };
}

router.use(requireAuth);

router.get("/notifications", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const page = boundedNotificationPage(req.query.limit, req.query.offset);
    const result = await listUserNotifications(eventId, dbUser.id, page.limit, page.offset);
    res.json(GetMyNotificationsResponse.parse({
      items: result.items.map(notificationResponse),
      unreadCount: result.unreadCount,
      nextOffset: result.nextOffset,
    }));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Notification ")) {
      res.status(400).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.patch("/notifications/:id/read", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const [updated] = await db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(
        eq(notificationsTable.id, req.params.id),
        eq(notificationsTable.eventId, eventId),
        eq(notificationsTable.recipientUserId, dbUser.id),
        sql`${notificationsTable.archivedAt} IS NULL`,
      ))
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }
    res.json(MarkNotificationReadResponse.parse(notificationResponse(updated)));
  } catch (error) {
    next(error);
  }
});

router.post("/notifications/read-all", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const updated = await db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(
        eq(notificationsTable.eventId, eventId),
        eq(notificationsTable.recipientUserId, dbUser.id),
        sql`${notificationsTable.readAt} IS NULL`,
        sql`${notificationsTable.archivedAt} IS NULL`,
      ))
      .returning({ id: notificationsTable.id });
    res.json(MarkAllNotificationsReadResponse.parse({ updatedCount: updated.length }));
  } catch (error) {
    next(error);
  }
});

router.get("/me", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const registration = await registrationForUser(dbUser.id);
    const response = toUserResponse(
      dbUser,
      await rolesForUser(dbUser.id),
      registration?.status ?? "NOT_STARTED",
    );
    res.json(GetCurrentUserResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.patch("/me/profile", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const parsed = UpdateMyProfileBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [updated] = await db
      .update(usersTable)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(usersTable.id, dbUser.id))
      .returning();
    const registration = await registrationForUser(dbUser.id);
    const response = toUserResponse(
      updated,
      await rolesForUser(dbUser.id),
      registration?.status ?? "NOT_STARTED",
    );
    res.json(UpdateMyProfileResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.get("/me/registration", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const registration = await registrationForUser(dbUser.id);
    if (!registration) {
      const draft = {
        id: `${dbUser.id}:${eventId}`,
        status: "DRAFT",
        name: dbUser.displayName,
        email: dbUser.email,
        organization: dbUser.organization,
        role: dbUser.roleDescription,
        githubUsername: dbUser.githubUsername,
        skills: dbUser.technicalSkills,
        areasOfInterest: dbUser.domainSkills,
        preferredTracks: dbUser.preferredTracks,
        teamStatus: dbUser.teamStatus,
        attendanceMode: dbUser.participationMode,
        accessibilityNotes: null,
        policyVersion,
        policiesAcceptedAt: null,
        policyAcknowledgements: {},
        submittedAt: null,
        updatedAt: new Date().toISOString(),
      };
      res.json(GetMyRegistrationResponse.parse(draft));
      return;
    }
    res.json(GetMyRegistrationResponse.parse(toRegistrationResponse(registration)));
  } catch (error) {
    next(error);
  }
});

router.put("/me/registration", async (req, res, next) => {
  try {
    const [[event], [config]] = await Promise.all([
      db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
      db.select({ registrationOpen: eventConfigsTable.registrationOpen }).from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
    ]);
    const availability = event && config
      ? effectiveEventAvailability(event.state, { registrationOpen: config.registrationOpen, cfpOpen: false })
      : null;
    if (!event || !availability?.registrationOpen) {
      res.status(409).json({ error: "Registration is not open for this event phase" });
      return;
    }
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const parsed = UpdateMyRegistrationBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const data = parsed.data;
    if (data.status !== "DRAFT" && data.status !== "SUBMITTED") {
      res.status(400).json({ error: "Participants can only save DRAFT or submit SUBMITTED registrations" });
      return;
    }
    const requestedStatus = data.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT";
    const acknowledgements = data.policyAcknowledgements ?? {};
    if (!data.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      res.status(400).json({ error: "A valid name and email address are required" });
      return;
    }
    if (
      requestedStatus === "SUBMITTED" &&
      !requiredPolicyKeys.every((key) => acknowledgements[key] === true)
    ) {
      res.status(400).json({ error: "All required policies must be acknowledged before submitting" });
      return;
    }
    const existing = await registrationForUser(dbUser.id);
    if (existing && !["DRAFT", "SUBMITTED"].includes(existing.status)) {
      res.status(409).json({ error: "This registration has already received an administrative decision" });
      return;
    }
    const transitionIssue = registrationTransitionError(existing?.status ?? "DRAFT", requestedStatus);
    if (transitionIssue) {
      res.status(409).json({ error: transitionIssue });
      return;
    }
    const now = new Date();
    const values = {
      eventId,
      userId: dbUser.id,
      status: requestedStatus as "DRAFT" | "SUBMITTED",
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      organization: data.organization ?? null,
      role: data.role ?? null,
      githubUsername: data.githubUsername ?? null,
      skills: data.skills,
      areasOfInterest: data.areasOfInterest,
      preferredTracks: data.preferredTracks,
      teamStatus: data.teamStatus ?? null,
      attendanceMode: data.attendanceMode ?? null,
      accessibilityNotes: data.accessibilityNotes ?? null,
      policyVersion,
      policyAcknowledgements: acknowledgements,
      policiesAcceptedAt:
        requestedStatus === "SUBMITTED" ? now : existing?.policiesAcceptedAt ?? null,
      submittedAt: requestedStatus === "SUBMITTED" ? now : existing?.submittedAt ?? null,
      updatedAt: now,
    };
    const [saved] = existing
      ? await db
          .update(registrationsTable)
          .set(values)
           .where(and(eq(registrationsTable.id, existing.id), eq(registrationsTable.eventId, eventId), eq(registrationsTable.userId, dbUser.id)))
          .returning()
      : await db
          .insert(registrationsTable)
          .values({ ...values, id: `${dbUser.id}:${eventId}` })
          .returning();
    await db.insert(auditLogsTable).values({
      id: randomUUID(),
      eventId,
      action: saved.status === "SUBMITTED" && existing?.status !== "SUBMITTED"
        ? "REGISTRATION_SUBMITTED"
        : "UPDATE_REGISTRATION",
      entityType: "registration",
      entityId: saved.id,
      actorUserId: dbUser.id,
      changes: sanitizeAuditChanges({
        before: existing ? { status: existing.status } : null,
        after: { status: saved.status },
      }),
    });
    res.json(UpdateMyRegistrationResponse.parse(toRegistrationResponse(saved)));
    if (saved.status === "SUBMITTED" && existing?.status !== "SUBMITTED") {
      void createNotification({
        eventId,
        recipientUserId: dbUser.id,
        type: "REGISTRATION_SUBMITTED",
        title: "Registration submitted",
        message: "Your event registration is now with the organizer for review.",
        actionUrl: "/dashboard",
        dedupeKey: `registration-submitted:${saved.id}:${saved.submittedAt?.toISOString() ?? "submitted"}`,
      });
      void queueEventEmail({
        eventId,
        template: "registration_received",
        to: saved.email,
        dedupeKey: `registration-received:${saved.id}`,
        context: { recipientName: saved.name, actionPath: "/dashboard" },
      });
    }
  } catch (error) {
    next(error);
  }
});

router.get("/dashboard", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const [registration, [event], [config], [membership], mentorRequests, onboarding, submissionStatus, notifications] = await Promise.all([
      registrationForUser(dbUser.id),
      db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
      db.select().from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
      db.select({ membership: teamMembersTable, team: teamsTable }).from(teamMembersTable).innerJoin(teamsTable, and(eq(teamsTable.id, teamMembersTable.teamId), eq(teamsTable.eventId, teamMembersTable.eventId))).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, dbUser.id), eq(teamMembersTable.active, true), eq(teamsTable.eventId, eventId))).limit(1),
      getMyMentorRequests(dbUser.id),
      getOnboardingChecklist(dbUser.id),
      getSubmissionStatusForUser(dbUser.id),
      listUserNotifications(eventId, dbUser.id, 6, 0),
    ]);
    if (!event || !config) {
      res.status(503).json({ error: "Event configuration is unavailable" });
      return;
    }
    const currentUser = toUserResponse(
      dbUser,
      await rolesForUser(dbUser.id),
      registration?.status ?? "NOT_STARTED",
    );
    const response = {
      user: currentUser,
      registration: registration
        ? toRegistrationResponse(registration)
        : {
            id: `${dbUser.id}:${eventId}`,
            status: "DRAFT",
            name: dbUser.displayName,
            email: dbUser.email,
            organization: dbUser.organization,
            role: dbUser.roleDescription,
            githubUsername: dbUser.githubUsername,
            skills: dbUser.technicalSkills,
            areasOfInterest: dbUser.domainSkills,
            preferredTracks: dbUser.preferredTracks,
            teamStatus: dbUser.teamStatus,
            attendanceMode: dbUser.participationMode,
            accessibilityNotes: null,
            policyVersion,
            policiesAcceptedAt: null,
            policyAcknowledgements: {},
            submittedAt: null,
            updatedAt: new Date().toISOString(),
          },
      event: {
        id: event.id,
        name: event.name,
        tagline: event.tagline,
        brandMode: config.brandMode,
        independenceNotice: config.independenceNotice,
        branding: config.branding,
        state: event.state,
        startsAt: iso(event.startsAt),
        endsAt: iso(event.endsAt),
        timezone: event.timezone,
        location: event.location,
        format: event.format,
        ...effectiveEventAvailability(event.state, config),
        supportContact: config.supportContact,
        socialLinks: config.socialLinks,
      },
      team: membership ? {
        id: membership.team.id,
        name: membership.team.name,
       memberCount: Number((await db.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, membership.team.id), eq(teamMembersTable.active, true))))[0]?.count ?? 0),
        maximumMembers: membership.team.maximumMembers,
        joinStatus: membership.team.joinStatus,
        role: membership.membership.role,
      } : null,
      selectedChallenge: membership?.team.challengeId ? (await db.select({ id: challengesTable.id, slug: challengesTable.slug, title: challengesTable.title }).from(challengesTable).where(and(eq(challengesTable.id, membership.team.challengeId), eq(challengesTable.eventId, eventId))).limit(1))[0] ?? null : null,
      nextScheduleItem: null,
       submissionStatus,
       mentorRequests,
       onboarding,
       notifications: notifications.items.map(notificationResponse),
      quickActions: [
        { id: "complete-profile", label: "Complete your profile", href: "/dashboard/profile" },
        { id: "review-challenges", label: "Review challenge briefs", href: "/challenges" },
        { id: "find-team", label: "Find or form a team", href: "/dashboard/team" },
      ],
    };
    res.json(GetParticipantDashboardResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.use("/admin", requireRole("ADMIN", "ORGANIZER"));

router.get("/admin/overview", async (_req, res, next) => {
  try {
    const [[users], [registrations], [submittedRegistrations], event] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(usersTable),
      db.select({ count: sql<number>`count(*)` }).from(registrationsTable).where(eq(registrationsTable.eventId, eventId)),
      db.select({ count: sql<number>`count(*)` }).from(registrationsTable).where(and(eq(registrationsTable.eventId, eventId), eq(registrationsTable.status, "SUBMITTED"))),
      getAdminEventConfig(),
    ]);
    if (!event) {
      res.status(503).json({ error: "Event configuration is unavailable" });
      return;
    }
    res.json(GetAdminOverviewResponse.parse({
      users: Number(users.count),
      registrations: Number(registrations.count),
      submittedRegistrations: Number(submittedRegistrations.count),
      event,
    }));
  } catch (error) {
    next(error);
  }
});

router.get("/admin/users", async (_req, res, next) => {
  try {
    const users = await db.select().from(usersTable).orderBy(asc(usersTable.createdAt));
    const response = await Promise.all(
      users.map(async (user) => {
        const registration = await registrationForUser(user.id);
        return toUserResponse(user, await rolesForUser(user.id), registration?.status ?? "NOT_STARTED");
      }),
    );
    res.json(ListAdminUsersResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.get("/admin/registrations", async (_req, res, next) => {
  try {
    const registrations = await db
      .select()
      .from(registrationsTable)
      .where(eq(registrationsTable.eventId, eventId))
      .orderBy(desc(registrationsTable.updatedAt));
    res.json(ListAdminRegistrationsResponse.parse(registrations.map(toRegistrationResponse)));
  } catch (error) {
    next(error);
  }
});

router.patch("/admin/registrations/:id/status", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const status = typeof req.body?.status === "string" ? req.body.status : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    const allowedStatuses = ["APPROVED", "REJECTED", "WAITLISTED", "CANCELLED", "CHECKED_IN"];
    if (!["UNDER_REVIEW", ...allowedStatuses].includes(status)) {
      res.status(400).json({ error: "A valid registration decision is required" });
      return;
    }
    if (requiresRegistrationDecisionReason(status) && !reason) {
      res.status(400).json({ error: "A decision reason is required" });
      return;
    }
    const [event] = await db
      .select({ state: eventsTable.state })
      .from(eventsTable)
      .where(eq(eventsTable.id, eventId))
      .limit(1);
    const operationError = eventOperationError("REGISTRATION", event?.state ?? "");
    if (operationError) {
      res.status(409).json({ error: operationError });
      return;
    }
    const [existing] = await db
      .select()
      .from(registrationsTable)
      .where(and(eq(registrationsTable.id, req.params.id), eq(registrationsTable.eventId, eventId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "Registration not found" });
      return;
    }
    const transitionIssue = registrationTransitionError(existing.status, status);
    if (transitionIssue) {
      res.status(409).json({ error: transitionIssue });
      return;
    }
    const now = new Date();
    const [updated] = await db
      .update(registrationsTable)
      .set({
        status: status as typeof registrationsTable.$inferInsert.status,
        decisionAt: now,
        decisionByUserId: dbUser.id,
        decisionReason: reason || null,
        updatedAt: now,
      })
      .where(and(eq(registrationsTable.id, existing.id), eq(registrationsTable.eventId, eventId)))
      .returning();
    await db.insert(auditLogsTable).values({
      id: randomUUID(),
      eventId,
      action: status === "APPROVED" ? "REGISTRATION_APPROVAL" : status === "REJECTED" ? "REGISTRATION_REJECTION" : "REGISTRATION_DECISION",
      entityType: "registration",
      entityId: updated.id,
      actorUserId: dbUser.id,
      changes: sanitizeAuditChanges({
        before: { status: existing.status },
        after: {
          status: updated.status,
          decisionAt: iso(updated.decisionAt),
          decisionByUserId: updated.decisionByUserId,
          decisionReason: updated.decisionReason,
        },
        reason: reason || null,
      }),
    });
    res.json(UpdateMyRegistrationResponse.parse(toRegistrationResponse(updated)));
    if (updated.status !== existing.status && ["APPROVED", "WAITLISTED", "REJECTED"].includes(updated.status)) {
      void createNotification({
        eventId,
        recipientUserId: existing.userId,
        type: updated.status === "APPROVED"
          ? "REGISTRATION_APPROVED"
          : updated.status === "WAITLISTED"
            ? "REGISTRATION_WAITLISTED"
            : "REGISTRATION_REJECTED",
        title: updated.status === "APPROVED"
          ? "Registration approved"
          : updated.status === "WAITLISTED"
            ? "You are on the event waitlist"
            : "Registration decision available",
        message: updated.decisionReason || "Your registration status has been updated by the organizer.",
        actionUrl: "/dashboard",
        dedupeKey: `registration-decision:${updated.id}:${updated.status}:${updated.decisionAt?.toISOString() ?? "decided"}`,
        metadata: { registrationStatus: updated.status },
      });
    }
  } catch (error) {
    next(error);
  }
});

router.get("/admin/config", async (_req, res, next) => {
  try {
    const response = await getAdminEventConfig();
    if (!response) {
      res.status(503).json({ error: "Event configuration is unavailable" });
      return;
    }
    res.json(GetAdminEventConfigResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.patch("/admin/config", async (req, res, next) => {
  try {
    const parsed = UpdateAdminEventConfigBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const { dbUser } = getAuthenticatedRequest(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authenticated user could not be provisioned" });
      return;
    }
    const update = parsed.data;
    const rawBody = req.body as Record<string, unknown>;
    const emergencyOverride = rawBody.emergencyOverride === true;
    const emergencyReason = typeof rawBody.emergencyReason === "string" ? rawBody.emergencyReason : undefined;
    if (update.startsAt && update.endsAt && new Date(update.startsAt).getTime() >= new Date(update.endsAt).getTime()) {
      res.status(400).json({ error: "Event end time must be after the start time" });
      return;
    }
    try {
      await db.transaction(async (tx) => {
        const [currentEvent] = await tx
          .select({ state: eventsTable.state })
          .from(eventsTable)
          .where(eq(eventsTable.id, eventId))
          .limit(1);
        if (!currentEvent) {
          throw new HttpError(503, "Event configuration is unavailable");
        }
        const transitionIssue = transitionError(currentEvent.state, update.state, {
          role: (req as typeof req & { dbRoles?: string[] }).dbRoles?.includes("ADMIN") ? "ADMIN" : undefined,
          emergencyOverride,
          reason: emergencyReason,
        });
        if (transitionIssue) {
          throw new HttpError(409, transitionIssue);
        }
        const availabilityIssue = eventAvailabilityError(update.state, update);
        if (availabilityIssue) {
          throw new HttpError(409, availabilityIssue);
        }
        await tx
          .update(eventsTable)
          .set({
            name: update.name,
            tagline: update.tagline,
            startsAt: update.startsAt ? new Date(update.startsAt) : null,
            endsAt: update.endsAt ? new Date(update.endsAt) : null,
            timezone: update.timezone,
            location: update.location ?? null,
            format: update.format ?? null,
            state: update.state as typeof eventsTable.$inferInsert.state,
            updatedAt: new Date(),
          })
          .where(eq(eventsTable.id, eventId));
        await tx
          .update(eventConfigsTable)
          .set({
            brandMode: update.brandMode as "independent" | "official",
            independenceNotice: update.independenceNotice,
            branding: update.branding,
            registrationOpen: update.registrationOpen,
            cfpOpen: update.cfpOpen,
            supportContact: update.supportContact ?? null,
            socialLinks: update.socialLinks,
            defaultTeamMaxMembers: update.defaultTeamMaxMembers,
            minimumTeamMembers: update.minimumTeamMembers,
            updatedAt: new Date(),
          })
          .where(eq(eventConfigsTable.eventId, eventId));
        if (currentEvent.state !== update.state) {
          await tx.insert(auditLogsTable).values({
            id: randomUUID(),
            eventId,
            action: "EVENT_STATE_TRANSITION",
            entityType: "event",
            entityId: eventId,
            actorUserId: dbUser.id,
            changes: sanitizeAuditChanges({
              before: { state: currentEvent.state },
              after: { state: update.state },
              reason: emergencyOverride ? emergencyReason : null,
              emergencyOverride,
            }),
          });
        }
        await tx.insert(auditLogsTable).values({
          id: randomUUID(),
          eventId,
          action: "UPDATE_EVENT_CONFIG",
          entityType: "event",
          entityId: eventId,
          actorUserId: dbUser.id,
          changes: sanitizeAuditChanges({
            before: { state: currentEvent.state },
            after: { state: update.state },
            configuration: update as unknown as Record<string, unknown>,
          }),
        });
      });
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      throw error;
    }
    const response = await getAdminEventConfig();
    res.json(GetAdminEventConfigResponse.parse(response));
  } catch (error) {
    next(error);
  }
});

router.get("/admin/audit-log", async (_req, res, next) => {
  try {
    const entries = await db
      .select()
      .from(auditLogsTable)
      .where(eq(auditLogsTable.eventId, eventId))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(100);
    res.json(ListAdminAuditLogResponse.parse(entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      actorUserId: entry.actorUserId,
      changes: entry.changes,
      createdAt: entry.createdAt.toISOString(),
    }))));
  } catch (error) {
    next(error);
  }
});

export default router;