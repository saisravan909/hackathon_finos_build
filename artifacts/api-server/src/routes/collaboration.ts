import { and, asc, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  CreateChallengeProposalBody,
  CreateChallengeProposalResponse,
  CreateTeamBody,
  CreateTeamResponse,
  GetMyTeamResponse,
  JoinTeamBody,
  JoinTeamParams,
  JoinTeamResponse,
  LeaveTeamParams,
  ListAdminChallengeProposalsResponse,
  ListAdminTeamsResponse,
  ListMyChallengeProposalsResponse,
  ListTeamsQueryParams,
  ListTeamsResponse,
  PublishChallengeProposalBody,
  PublishChallengeProposalParams,
  PublishChallengeProposalResponse,
  ReviewChallengeProposalBody,
  ReviewChallengeProposalParams,
  ReviewChallengeProposalResponse,
  ReviewTeamJoinRequestBody,
  ReviewTeamJoinRequestParams,
  ReviewTeamJoinRequestResponse,
  SubmitMyChallengeProposalParams,
  SubmitMyChallengeProposalResponse,
  TransferTeamCaptainBody,
  UpdateMyChallengeProposalBody,
  UpdateMyChallengeProposalParams,
  UpdateMyChallengeProposalResponse,
  UpdateTeamBody,
  UpdateTeamParams,
  UpdateTeamResponse,
} from "@workspace/api-zod";
import {
  auditLogsTable,
  challengesTable,
  challengeProposalsTable,
  db,
  eventConfigsTable,
  eventsTable,
  teamJoinRequestsTable,
  teamMembersTable,
  teamsTable,
  tracksTable,
  usersTable,
} from "@workspace/db";
import { requireAuth, requireRole, getAuthenticatedRequest } from "../middlewares/auth";
import { queueEventEmail } from "../lib/email";
import { sanitizeAuditChanges } from "../lib/security";
import { calculateReadinessScore, challengeReadinessRubric, evaluateTeamJoin } from "./collaboration-rules";
import { effectiveEventAvailability, eventOperationError, isChallengeProposalLifecycleState, isTeamLifecycleState } from "./event-rules";
import { configuredEventId, DEFAULT_EVENT_ID } from "../lib/event-context";
import { createNotification, notifyEventRoles, notifyTeamCaptain } from "../lib/notifications";

const router: IRouter = Router();
const eventId = configuredEventId();

const rubric = challengeReadinessRubric;
type TeamFilterParams = {
  track?: string;
  challenge?: string;
  skill?: string;
  spaceAvailable?: boolean;
  participationMode?: string;
  timezone?: string;
};

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

async function assertEventOperation(operation: "CHALLENGE_PROPOSAL" | "TEAM_FORMATION") {
  const [event] = await db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1);
  const message = eventOperationError(operation, event?.state ?? "");
  if (message) throw new HttpError(409, message);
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

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 72) || "team";
}

function listValue(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function proposalTextFields() {
  return [
    "title", "shortDescription", "businessProblem", "financialServicesRelevance",
    "technicalProblem", "desiredOutcome", "expectedOpenSourceArtifact",
    "publicSyntheticDatasets", "relevantIssues", "maintainerContact",
    "mentorAvailability", "difficulty", "securityConsiderations",
    "privacyConsiderations", "dependencies", "continuationPathway",
  ] as const;
}

function proposalResponse(
  proposal: typeof challengeProposalsTable.$inferSelect,
  ownerDisplayName: string,
  trackName: string | null = null,
) {
  return {
    id: proposal.id,
    ownerUserId: proposal.ownerUserId,
    ownerDisplayName,
    trackId: proposal.trackId,
    title: proposal.title,
    shortDescription: proposal.shortDescription,
    businessProblem: proposal.businessProblem,
    financialServicesRelevance: proposal.financialServicesRelevance,
    technicalProblem: proposal.technicalProblem,
    finosTechnologies: proposal.finosTechnologies,
    desiredOutcome: proposal.desiredOutcome,
    expectedOpenSourceArtifact: proposal.expectedOpenSourceArtifact,
    recommendedTechnologies: proposal.recommendedTechnologies,
    publicSyntheticDatasets: proposal.publicSyntheticDatasets,
    starterRepositories: proposal.starterRepositories,
    relevantIssues: proposal.relevantIssues,
    maintainerContact: proposal.maintainerContact,
    mentorAvailability: proposal.mentorAvailability,
    skillsRequired: proposal.skillsRequired,
    difficulty: proposal.difficulty,
    securityConsiderations: proposal.securityConsiderations,
    privacyConsiderations: proposal.privacyConsiderations,
    dependencies: proposal.dependencies,
    successCriteria: proposal.successCriteria,
    stretchGoals: proposal.stretchGoals,
    continuationPathway: proposal.continuationPathway,
    status: proposal.status,
    readinessScores: proposal.readinessScores,
    readinessScore: proposal.readinessScore,
    reviewerNotes: proposal.reviewerNotes,
    reviewedAt: iso(proposal.reviewedAt),
    submittedAt: iso(proposal.submittedAt),
    updatedAt: proposal.updatedAt.toISOString(),
    ownerEmail: undefined,
    trackName,
  };
}

async function proposalWithOwner(id: string) {
  const [row] = await db
    .select({ proposal: challengeProposalsTable, owner: usersTable, track: tracksTable })
    .from(challengeProposalsTable)
    .innerJoin(usersTable, eq(usersTable.id, challengeProposalsTable.ownerUserId))
    .leftJoin(tracksTable, and(eq(tracksTable.id, challengeProposalsTable.trackId), eq(tracksTable.eventId, challengeProposalsTable.eventId)))
    .where(and(eq(challengeProposalsTable.id, id), eq(challengeProposalsTable.eventId, eventId)))
    .limit(1);
  return row;
}

function proposalAdminResponse(row: Awaited<ReturnType<typeof proposalWithOwner>>) {
  if (!row) return null;
  return {
    ...proposalResponse(row.proposal, row.owner.displayName, row.track?.name ?? null),
    ownerEmail: row.owner.email,
  };
}

async function validateTeamReferences(trackId: string | null | undefined, challengeId: string | null | undefined) {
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

async function assertTeamLifecycle() {
  const [[event], [config]] = await Promise.all([
    db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
    db.select({ registrationOpen: eventConfigsTable.registrationOpen }).from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
  ]);
  const availability = event && config
    ? effectiveEventAvailability(event.state, { ...config, cfpOpen: false })
    : null;
  if (!event || !availability?.registrationOpen || !isTeamLifecycleState(event.state)) {
    throw new HttpError(409, "Team formation is not open for this event phase");
  }
}

async function teamSummary(team: typeof teamsTable.$inferSelect) {
  const [[memberCount], [track], [challenge]] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, team.eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true))),
    team.trackId ? db.select().from(tracksTable).where(and(eq(tracksTable.id, team.trackId), eq(tracksTable.eventId, team.eventId))).limit(1) : Promise.resolve([]),
    team.challengeId ? db.select().from(challengesTable).where(and(eq(challengesTable.id, team.challengeId), eq(challengesTable.eventId, team.eventId), eq(challengesTable.status, "PUBLISHED"))).limit(1) : Promise.resolve([]),
  ]);
  return {
    id: team.id,
    name: team.name,
    slug: team.slug,
    description: team.description,
    trackSlug: track?.slug ?? null,
    trackName: track?.name ?? null,
    challengeSlug: challenge?.slug ?? null,
    challengeTitle: challenge?.title ?? null,
    memberCount: Number(memberCount.count),
    maximumMembers: team.maximumMembers,
    skills: team.skillsAvailable,
    skillsAvailable: team.skillsAvailable,
    skillsNeeded: team.skillsNeeded,
    joinStatus: team.joinStatus,
    participationMode: team.participationMode,
    timezone: team.timezone,
    isPublic: team.isPublic,
  };
}

async function teamDetail(team: typeof teamsTable.$inferSelect, userId: string, includeRequests = true) {
  const summary = await teamSummary(team);
  const [members, requests, [myMembership]] = await Promise.all([
    db.select({ member: teamMembersTable, user: usersTable }).from(teamMembersTable).innerJoin(usersTable, eq(usersTable.id, teamMembersTable.userId)).where(and(eq(teamMembersTable.eventId, team.eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true))).orderBy(asc(teamMembersTable.joinedAt)),
    includeRequests
      ? db.select({ request: teamJoinRequestsTable, user: usersTable }).from(teamJoinRequestsTable).innerJoin(usersTable, eq(usersTable.id, teamJoinRequestsTable.userId)).where(and(eq(teamJoinRequestsTable.eventId, team.eventId), eq(teamJoinRequestsTable.teamId, team.id), eq(teamJoinRequestsTable.status, "PENDING"))).orderBy(asc(teamJoinRequestsTable.createdAt))
      : Promise.resolve([]),
    db.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, team.eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.userId, userId), eq(teamMembersTable.active, true))).limit(1),
  ]);
  const isCaptain = myMembership?.role === "CAPTAIN";
  return {
    ...summary,
    members: members.map(({ member, user }) => ({
      id: member.id,
      userId: user.id,
      displayName: user.displayName,
      organization: user.organization,
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
    })),
    pendingRequests: isCaptain ? requests.map(({ request, user }) => ({
      id: request.id,
      teamId: request.teamId,
      userId: request.userId,
      displayName: user.displayName,
      message: request.message,
      status: request.status,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    })) : [],
    myMembershipRole: myMembership?.role ?? null,
    isCaptain,
  };
}

async function activeMembership(userId: string, scopedEventId = configuredEventId()) {
  const [membership] = await db.select({ membership: teamMembersTable, team: teamsTable }).from(teamMembersTable).innerJoin(teamsTable, and(eq(teamsTable.id, teamMembersTable.teamId), eq(teamsTable.eventId, teamMembersTable.eventId))).where(and(eq(teamMembersTable.eventId, scopedEventId), eq(teamMembersTable.userId, userId), eq(teamMembersTable.active, true))).limit(1);
  return membership;
}

export async function getPublicTeams(params: TeamFilterParams) {
  const teams = await db.select().from(teamsTable).where(and(eq(teamsTable.eventId, eventId), eq(teamsTable.isPublic, true))).orderBy(desc(teamsTable.updatedAt));
  const summaries = await Promise.all(teams.map((team) => teamSummary(team)));
  return summaries.filter((team) => {
    const trackMatch = !params.track || team.trackSlug === params.track || team.trackName === params.track;
    const challengeMatch = !params.challenge || team.challengeSlug === params.challenge || team.challengeTitle === params.challenge;
    const skillMatch = !params.skill || team.skillsNeeded.some((skill) => skill.toLowerCase().includes(params.skill!.toLowerCase()));
    const spaceMatch = params.spaceAvailable === undefined || (params.spaceAvailable ? team.memberCount < team.maximumMembers : team.memberCount >= team.maximumMembers);
    const modeMatch = !params.participationMode || team.participationMode.toLowerCase() === params.participationMode.toLowerCase();
    const timezoneMatch = !params.timezone || team.timezone.toLowerCase() === params.timezone.toLowerCase();
    return trackMatch && challengeMatch && skillMatch && spaceMatch && modeMatch && timezoneMatch;
  });
}

const proposalRouter: IRouter = Router();
proposalRouter.use(requireAuth);

proposalRouter.get("/me/challenge-proposals", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const rows = await db.select().from(challengeProposalsTable).where(and(eq(challengeProposalsTable.eventId, eventId), eq(challengeProposalsTable.ownerUserId, dbUser!.id))).orderBy(desc(challengeProposalsTable.updatedAt));
    res.json(ListMyChallengeProposalsResponse.parse(rows.map((proposal) => proposalResponse(proposal, dbUser!.displayName))));
  } catch (error) { next(error); }
});

proposalRouter.post("/me/challenge-proposals", async (req, res, next) => {
  try {
    const [[event], [config]] = await Promise.all([
      db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
      db.select({ cfpOpen: eventConfigsTable.cfpOpen }).from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
    ]);
    const availability = event && config
      ? effectiveEventAvailability(event.state, { registrationOpen: false, cfpOpen: config.cfpOpen })
      : null;
    if (!event || !availability?.cfpOpen || !isChallengeProposalLifecycleState(event.state)) throw new HttpError(409, "Challenge proposals are not open for this event phase");
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateChallengeProposalBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (parsed.data.trackId) await validateTeamReferences(parsed.data.trackId, null);
    const [proposal] = await db.insert(challengeProposalsTable).values({ id: randomUUID(), eventId, ownerUserId: dbUser!.id, ...parsed.data }).returning();
    await writeAudit(dbUser!.id, "CREATE_CHALLENGE_PROPOSAL", "challenge_proposal", proposal.id, { after: { status: proposal.status, trackId: proposal.trackId } });
    res.status(201).json(CreateChallengeProposalResponse.parse(proposalResponse(proposal, dbUser!.displayName)));
  } catch (error) { next(error); }
});

proposalRouter.patch("/me/challenge-proposals/:id", async (req, res, next) => {
  try {
    const [[event], [config]] = await Promise.all([
      db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
      db.select({ cfpOpen: eventConfigsTable.cfpOpen }).from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
    ]);
    const availability = event && config
      ? effectiveEventAvailability(event.state, { registrationOpen: false, cfpOpen: config.cfpOpen })
      : null;
    if (!event || !availability?.cfpOpen || !isChallengeProposalLifecycleState(event.state)) throw new HttpError(409, "Challenge proposals are not open for this event phase");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = UpdateMyChallengeProposalParams.parse(req.params);
    const parsed = UpdateMyChallengeProposalBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [existing] = await db.select().from(challengeProposalsTable).where(and(eq(challengeProposalsTable.id, params.id), eq(challengeProposalsTable.ownerUserId, dbUser!.id), eq(challengeProposalsTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Challenge proposal not found");
    if (!["DRAFT", "NEEDS_CHANGES", "REJECTED"].includes(existing.status)) throw new HttpError(409, "This proposal is no longer editable");
    if (parsed.data.trackId) await validateTeamReferences(parsed.data.trackId, null);
    const [proposal] = await db.update(challengeProposalsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(challengeProposalsTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, "UPDATE_CHALLENGE_PROPOSAL", "challenge_proposal", proposal.id, { before: { status: existing.status }, after: { status: proposal.status } });
    res.json(UpdateMyChallengeProposalResponse.parse(proposalResponse(proposal, dbUser!.displayName)));
  } catch (error) { next(error); }
});

proposalRouter.post("/me/challenge-proposals/:id", async (req, res, next) => {
  try {
    const [[event], [config]] = await Promise.all([
      db.select({ state: eventsTable.state }).from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
      db.select({ cfpOpen: eventConfigsTable.cfpOpen }).from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
    ]);
    const availability = event && config
      ? effectiveEventAvailability(event.state, { registrationOpen: false, cfpOpen: config.cfpOpen })
      : null;
    if (!event || !availability?.cfpOpen || !isChallengeProposalLifecycleState(event.state)) throw new HttpError(409, "Challenge proposals are not open for this event phase");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = SubmitMyChallengeProposalParams.parse(req.params);
    const [existing] = await db.select().from(challengeProposalsTable).where(and(eq(challengeProposalsTable.id, params.id), eq(challengeProposalsTable.ownerUserId, dbUser!.id), eq(challengeProposalsTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Challenge proposal not found");
    if (!["DRAFT", "NEEDS_CHANGES", "REJECTED"].includes(existing.status)) throw new HttpError(409, "This proposal is already in review");
    const hasMissingText = proposalTextFields().some((field) => !existing[field].trim());
    if (hasMissingText || existing.successCriteria.length === 0 || existing.skillsRequired.length === 0) throw new HttpError(400, "Complete the proposal brief, required skills, and success criteria before submitting");
    const [proposal] = await db.update(challengeProposalsTable).set({ status: "SUBMITTED", submittedAt: new Date(), updatedAt: new Date() }).where(eq(challengeProposalsTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, "SUBMIT_CHALLENGE_PROPOSAL", "challenge_proposal", proposal.id, { before: { status: existing.status }, after: { status: proposal.status } });
    res.json(SubmitMyChallengeProposalResponse.parse(proposalResponse(proposal, dbUser!.displayName)));
    void notifyEventRoles(eventId, ["ADMIN", "ORGANIZER"], {
      type: "CHALLENGE_PROPOSAL_SUBMITTED",
      title: "Challenge proposal submitted",
      message: `${proposal.title} is ready for organizer review.`,
      actionUrl: "/admin",
      dedupeKey: `challenge-proposal-submitted:${proposal.id}:${proposal.submittedAt?.toISOString() ?? "submitted"}`,
      metadata: { proposalId: proposal.id },
    });
    void queueEventEmail({
      eventId,
      template: "challenge_proposal_received",
      to: dbUser!.email,
      dedupeKey: `challenge-proposal-received:${proposal.id}:${proposal.submittedAt?.toISOString() ?? "submitted"}`,
      context: { recipientName: dbUser!.displayName, proposalTitle: proposal.title, actionPath: "/propose-challenge" },
    });
  } catch (error) { next(error); }
});

const teamRouter: IRouter = Router();
teamRouter.use(requireAuth);

teamRouter.get("/me/team", async (req, res, next) => {
  try {
    const { dbUser } = getAuthenticatedRequest(req);
    const membership = await activeMembership(dbUser!.id);
    const response = membership ? await teamDetail(membership.team, dbUser!.id) : null;
    res.json(GetMyTeamResponse.parse(response));
  } catch (error) { next(error); }
});

teamRouter.get("/teams", async (req, res, next) => {
  try {
    const params = ListTeamsQueryParams.parse(req.query);
    res.json(ListTeamsResponse.parse(await getPublicTeams(params)));
  } catch (error) { next(error); }
});

teamRouter.post("/teams", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const parsed = CreateTeamBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    if (await activeMembership(dbUser!.id)) throw new HttpError(409, "You already belong to an active team");
    const [config] = await db.select().from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1);
    const minimum = config?.minimumTeamMembers ?? 2;
    if (parsed.data.maximumMembers < minimum || parsed.data.maximumMembers > 50) throw new HttpError(400, `Maximum team size must be between ${minimum} and 50`);
    await validateTeamReferences(parsed.data.trackId ?? null, parsed.data.challengeId ?? null);
    const teamId = randomUUID();
    const slugBase = slugify(parsed.data.name);
    const slug = `${slugBase}-${teamId.slice(0, 8)}`;
    await db.transaction(async (tx) => {
      await tx.insert(teamsTable).values({ id: teamId, eventId, slug, ...parsed.data });
      await tx.insert(teamMembersTable).values({ id: randomUUID(), eventId, teamId, userId: dbUser!.id, role: "CAPTAIN" });
    });
     const [team] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, teamId), eq(teamsTable.eventId, eventId)));
    if (!team) throw new HttpError(500, "Team creation did not return a team");
    await writeAudit(dbUser!.id, "CREATE_TEAM", "team", teamId, { after: { name: team.name, maximumMembers: team.maximumMembers, joinStatus: team.joinStatus } });
    res.status(201).json(CreateTeamResponse.parse(await teamDetail(team, dbUser!.id)));
  } catch (error) { next(error); }
});

teamRouter.patch("/teams/:id", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const params = UpdateTeamParams.parse(req.params);
    const parsed = UpdateTeamBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
     const [membership] = await db.select({ membership: teamMembersTable, team: teamsTable }).from(teamMembersTable).innerJoin(teamsTable, and(eq(teamsTable.id, teamMembersTable.teamId), eq(teamsTable.eventId, teamMembersTable.eventId))).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.active, true), eq(teamsTable.eventId, eventId))).limit(1);
    if (!membership) throw new HttpError(404, "Team not found");
    if (membership.membership.role !== "CAPTAIN") throw new HttpError(403, "Only the captain can update this team");
    if (membership.team.challengeId && parsed.data.challengeId !== membership.team.challengeId) throw new HttpError(403, "Only the captain can change the selected challenge");
    const [[memberCount], [config]] = await Promise.all([
       db.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.active, true))),
      db.select().from(eventConfigsTable).where(eq(eventConfigsTable.eventId, eventId)).limit(1),
    ]);
    if (parsed.data.maximumMembers < Number(memberCount.count) || parsed.data.maximumMembers < (config?.minimumTeamMembers ?? 2)) throw new HttpError(400, "Maximum team size cannot be below current membership or the event minimum");
    await validateTeamReferences(parsed.data.trackId ?? null, parsed.data.challengeId ?? null);
     await db.update(teamsTable).set({ ...parsed.data, updatedAt: new Date() }).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId)));
     const [team] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId)));
    await writeAudit(dbUser!.id, "UPDATE_TEAM", "team", team.id, { before: { name: membership.team.name, maximumMembers: membership.team.maximumMembers }, after: { name: team.name, maximumMembers: team.maximumMembers } });
    res.json(UpdateTeamResponse.parse(await teamDetail(team, dbUser!.id)));
  } catch (error) { next(error); }
});

teamRouter.post("/teams/:id/join", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const params = JoinTeamParams.parse(req.params);
    const parsed = JoinTeamBody.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select id from teams where id = ${params.id} and event_id = ${eventId} for update`);
      const [team] = await tx.select().from(teamsTable).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId))).limit(1);
      if (!team) throw new HttpError(404, "Team not found");
       const [existingMembership] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.active, true))).limit(1);
      if (existingMembership) throw new HttpError(409, "You already belong to an active team");
      const [count] = await tx.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true)));
      if (Number(count.count) >= team.maximumMembers) throw new HttpError(409, "This team is full");
      if (team.joinStatus === "CLOSED") throw new HttpError(409, "This team is not accepting members");
      if (team.joinStatus === "REQUEST_ONLY") {
         const [existingRequest] = await tx.select().from(teamJoinRequestsTable).where(and(eq(teamJoinRequestsTable.eventId, eventId), eq(teamJoinRequestsTable.teamId, team.id), eq(teamJoinRequestsTable.userId, dbUser!.id), eq(teamJoinRequestsTable.status, "PENDING"))).limit(1);
        const decision = evaluateTeamJoin({ status: team.joinStatus, memberCount: Number(count.count), maximumMembers: team.maximumMembers, hasActiveMembership: Boolean(existingMembership), hasPendingRequest: Boolean(existingRequest) });
        if (decision === "REJECT") throw new HttpError(409, existingRequest ? "You already have a pending request for this team" : "This team is full, closed, or you already belong to a team");
         const [request] = await tx.insert(teamJoinRequestsTable).values({ id: randomUUID(), eventId, teamId: team.id, userId: dbUser!.id, message: parsed.data.message ?? null }).returning();
        return { request };
      }
       await tx.insert(teamMembersTable).values({ id: randomUUID(), eventId, teamId: team.id, userId: dbUser!.id, role: "MEMBER" });
      return { team };
    });
    if ("request" in result && result.request) {
      const request = result.request;
      await writeAudit(dbUser!.id, "CREATE_TEAM_JOIN_REQUEST", "team_join_request", request.id, { teamId: request.teamId, after: { status: request.status } });
      res.json(JoinTeamResponse.parse({ id: request.id, teamId: request.teamId, userId: request.userId, displayName: dbUser!.displayName, message: request.message, status: request.status, createdAt: request.createdAt.toISOString(), updatedAt: request.updatedAt.toISOString() }));
      const [[captain], [team]] = await Promise.all([
        db.select({ email: usersTable.email, name: usersTable.displayName })
          .from(teamMembersTable)
          .innerJoin(usersTable, eq(usersTable.id, teamMembersTable.userId))
           .where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, request.teamId), eq(teamMembersTable.role, "CAPTAIN"), eq(teamMembersTable.active, true)))
          .limit(1),
         db.select({ name: teamsTable.name }).from(teamsTable).where(and(eq(teamsTable.id, request.teamId), eq(teamsTable.eventId, eventId))).limit(1),
      ]);
      if (captain) {
        void notifyTeamCaptain(eventId, request.teamId, {
          type: "TEAM_JOIN_REQUEST",
          title: "New team join request",
          message: `${dbUser!.displayName} asked to join your team.`,
          actionUrl: "/teams",
          dedupeKey: `team-join-request:${request.id}`,
          metadata: { requestId: request.id },
        });
        void queueEventEmail({
          eventId,
          template: "team_invitation",
          to: captain.email,
          dedupeKey: `team-invitation:${request.id}`,
          context: { recipientName: captain.name, teamName: team?.name, actionPath: "/teams" },
        });
      }
    } else {
      await writeAudit(dbUser!.id, "JOIN_TEAM", "team", result.team.id, { userId: dbUser!.id, role: "MEMBER" });
      res.json(JoinTeamResponse.parse(await teamDetail(result.team, dbUser!.id)));
      void queueEventEmail({
        eventId,
        template: "team_join_accepted",
        to: dbUser!.email,
        dedupeKey: `team-join-accepted:${result.team.id}:${dbUser!.id}`,
        context: { recipientName: dbUser!.displayName, teamName: result.team.name, actionPath: "/teams" },
      });
      void createNotification({
        eventId,
        recipientUserId: dbUser!.id,
        type: "TEAM_JOIN_ACCEPTED",
        title: "You joined a team",
        message: `You are now a member of ${result.team.name}.`,
         actionUrl: "/teams",
        dedupeKey: `team-join-accepted:${result.team.id}:${dbUser!.id}`,
        metadata: { teamId: result.team.id },
      });
    }
  } catch (error) { next(error); }
});

teamRouter.post("/teams/:id/leave", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const params = LeaveTeamParams.parse(req.params);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select id from teams where id = ${params.id} and event_id = ${eventId} for update`);
      const [membership] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.active, true))).limit(1);
      if (!membership) throw new HttpError(404, "Active team membership not found");
      const [team] = await tx.select().from(teamsTable).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId))).limit(1);
      if (!team) throw new HttpError(404, "Team not found");
      const [activeMembers] = await tx.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true)));
      if (membership.role === "CAPTAIN" && Number(activeMembers.count) > 1) {
        const [successor] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true), eq(teamMembersTable.userId, sql`${dbUser!.id}`))).limit(1);
        const [nextMember] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, team.id), eq(teamMembersTable.active, true), sql`${teamMembersTable.id} <> ${successor.id}`)).orderBy(asc(teamMembersTable.joinedAt)).limit(1);
        if (nextMember) await tx.update(teamMembersTable).set({ role: "CAPTAIN" }).where(eq(teamMembersTable.id, nextMember.id));
      }
      await tx.update(teamMembersTable).set({ active: false, leftAt: new Date() }).where(eq(teamMembersTable.id, membership.id));
    });
     await writeAudit(dbUser!.id, "LEAVE_TEAM", "team", params.id, { userId: dbUser!.id });
    res.status(204).send();
  } catch (error) { next(error); }
});

teamRouter.patch("/teams/:id/captain", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const params = UpdateTeamParams.parse(req.params);
    const parsed = TransferTeamCaptainBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select id from teams where id = ${params.id} and event_id = ${eventId} for update`);
      const [captain] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.role, "CAPTAIN"), eq(teamMembersTable.active, true))).limit(1);
      if (!captain) throw new HttpError(403, "Only the current captain can transfer captaincy");
      const [successor] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.userId, parsed.data.userId), eq(teamMembersTable.active, true))).limit(1);
      if (!successor) throw new HttpError(400, "Captaincy can only be transferred to an active team member");
      await tx.update(teamMembersTable).set({ role: "MEMBER" }).where(eq(teamMembersTable.id, captain.id));
      await tx.update(teamMembersTable).set({ role: "CAPTAIN" }).where(eq(teamMembersTable.id, successor.id));
    });
    const [team] = await db.select().from(teamsTable).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId))).limit(1);
     await writeAudit(dbUser!.id, "TEAM_ROLE_CHANGE", "team", params.id, { before: { captainUserId: dbUser!.id }, after: { captainUserId: parsed.data.userId }, reason: "captain transfer" });
    res.json(UpdateTeamResponse.parse(await teamDetail(team, dbUser!.id)));
  } catch (error) { next(error); }
});

teamRouter.patch("/teams/:id/join-requests/:requestId", async (req, res, next) => {
  try {
    await assertTeamLifecycle();
    const { dbUser } = getAuthenticatedRequest(req);
    const params = ReviewTeamJoinRequestParams.parse(req.params);
    const parsed = ReviewTeamJoinRequestBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select id from teams where id = ${params.id} and event_id = ${eventId} for update`);
      const [captain] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.userId, dbUser!.id), eq(teamMembersTable.role, "CAPTAIN"), eq(teamMembersTable.active, true))).limit(1);
      if (!captain) throw new HttpError(403, "Only the captain can review join requests");
      const [request] = await tx.select().from(teamJoinRequestsTable).where(and(eq(teamJoinRequestsTable.eventId, eventId), eq(teamJoinRequestsTable.id, params.requestId), eq(teamJoinRequestsTable.teamId, params.id), eq(teamJoinRequestsTable.status, "PENDING"))).limit(1);
      if (!request) throw new HttpError(404, "Pending join request not found");
      if (parsed.data.status === "ACCEPTED") {
       const [team] = await tx.select().from(teamsTable).where(and(eq(teamsTable.id, params.id), eq(teamsTable.eventId, eventId))).limit(1);
        const [count] = await tx.select({ count: sql<number>`count(*)` }).from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.teamId, params.id), eq(teamMembersTable.active, true)));
        if (Number(count.count) >= team.maximumMembers) throw new HttpError(409, "This team is full");
       const [otherTeam] = await tx.select().from(teamMembersTable).where(and(eq(teamMembersTable.eventId, eventId), eq(teamMembersTable.userId, request.userId), eq(teamMembersTable.active, true))).limit(1);
        if (otherTeam) throw new HttpError(409, "This participant already belongs to an active team");
         await tx.insert(teamMembersTable).values({ id: randomUUID(), eventId, teamId: params.id, userId: request.userId, role: "MEMBER" });
      }
      const [updated] = await tx.update(teamJoinRequestsTable).set({ status: parsed.data.status, updatedAt: new Date() }).where(eq(teamJoinRequestsTable.id, request.id)).returning();
      return updated;
    });
      await writeAudit(dbUser!.id, "REVIEW_TEAM_JOIN_REQUEST", "team_join_request", result.id, { after: { status: result.status }, teamId: result.teamId, userId: result.userId });
     const [user] = await db.select().from(usersTable).where(eq(usersTable.id, result.userId)).limit(1);
    res.json(ReviewTeamJoinRequestResponse.parse({ id: result.id, teamId: result.teamId, userId: result.userId, displayName: user?.displayName ?? "Participant", message: result.message, status: result.status, createdAt: result.createdAt.toISOString(), updatedAt: result.updatedAt.toISOString() }));
    if (result.status === "ACCEPTED" && user) {
       const [team] = await db.select({ name: teamsTable.name }).from(teamsTable).where(and(eq(teamsTable.id, result.teamId), eq(teamsTable.eventId, eventId))).limit(1);
      void queueEventEmail({
        eventId,
        template: "team_join_accepted",
        to: user.email,
        dedupeKey: `team-join-accepted:${result.id}`,
        context: { recipientName: user.displayName, teamName: team?.name, actionPath: "/teams" },
      });
       void createNotification({
         eventId,
         recipientUserId: result.userId,
         type: "TEAM_JOIN_ACCEPTED",
         title: "Your team request was accepted",
         message: `You have been added to ${team?.name ?? "the team"}.`,
         actionUrl: "/teams",
         dedupeKey: `team-join-accepted:${result.id}`,
         metadata: { teamId: result.teamId, requestId: result.id },
       });
    }
  } catch (error) { next(error); }
});

const adminRouter: IRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN", "ORGANIZER"));

adminRouter.get("/admin/challenge-proposals", async (_req, res, next) => {
  try {
    const proposals = await db.select().from(challengeProposalsTable).where(eq(challengeProposalsTable.eventId, eventId)).orderBy(desc(challengeProposalsTable.updatedAt));
    const response = await Promise.all(proposals.map(async (proposal) => proposalAdminResponse(await proposalWithOwner(proposal.id))));
    res.json(ListAdminChallengeProposalsResponse.parse(response.filter(Boolean)));
  } catch (error) { next(error); }
});

adminRouter.patch("/admin/challenge-proposals/:id/review", async (req, res, next) => {
  try {
    await assertEventOperation("CHALLENGE_PROPOSAL");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = ReviewChallengeProposalParams.parse(req.params);
    const parsed = ReviewChallengeProposalBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const scores = parsed.data.scores;
    for (const [key, maximum] of Object.entries(rubric)) {
      if (typeof scores[key] !== "number" || scores[key] < 0 || scores[key] > maximum) throw new HttpError(400, `Score for ${key} must be between 0 and ${maximum}`);
    }
    let total: number;
    try {
      total = calculateReadinessScore(scores);
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : "Invalid rubric scores");
    }
    const [existing] = await db.select().from(challengeProposalsTable).where(and(eq(challengeProposalsTable.id, params.id), eq(challengeProposalsTable.eventId, eventId))).limit(1);
    if (!existing) throw new HttpError(404, "Challenge proposal not found");
    if (existing.status !== "SUBMITTED") throw new HttpError(409, "Only submitted proposals can be reviewed");
    const [proposal] = await db.update(challengeProposalsTable).set({ readinessScores: scores, readinessScore: total, reviewerNotes: parsed.data.reviewerNotes.trim() || null, status: parsed.data.decision, reviewedByUserId: dbUser!.id, reviewedAt: new Date(), approvedAt: parsed.data.decision === "APPROVED" ? new Date() : null, updatedAt: new Date() }).where(eq(challengeProposalsTable.id, existing.id)).returning();
    await writeAudit(dbUser!.id, "REVIEW_CHALLENGE_PROPOSAL", "challenge_proposal", existing.id, { before: { status: existing.status }, after: { status: proposal.status }, decision: parsed.data.decision, scores, reviewerNotes: parsed.data.reviewerNotes });
    const response = proposalAdminResponse(await proposalWithOwner(proposal.id));
    res.json(ReviewChallengeProposalResponse.parse(response));
    const [owner] = await db.select({ email: usersTable.email, name: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, proposal.ownerUserId)).limit(1);
    if (owner) {
      const template = proposal.status === "APPROVED" ? "challenge_approved" : proposal.status === "NEEDS_CHANGES" ? "challenge_needs_changes" : null;
      if (template) {
        void createNotification({
          eventId,
          recipientUserId: proposal.ownerUserId,
          type: template === "challenge_approved" ? "CHALLENGE_APPROVED" : "CHALLENGE_NEEDS_CHANGES",
          title: template === "challenge_approved" ? "Challenge proposal approved" : "Challenge proposal needs changes",
          message: template === "challenge_approved"
            ? "Your challenge proposal was approved and is ready for publication."
            : "The organizer requested changes to your challenge proposal.",
          actionUrl: "/propose-challenge",
          dedupeKey: `challenge-proposal-review:${proposal.id}:${proposal.status}:${proposal.reviewedAt?.toISOString() ?? "reviewed"}`,
          metadata: { proposalId: proposal.id, status: proposal.status },
        });
        void queueEventEmail({
          eventId,
          template,
          to: owner.email,
          dedupeKey: `challenge-proposal-review:${proposal.id}:${proposal.status}:${proposal.reviewedAt?.toISOString() ?? "reviewed"}`,
          context: { recipientName: owner.name, proposalTitle: proposal.title, actionPath: template === "challenge_needs_changes" ? "/propose-challenge" : "/challenges" },
        });
      }
    }
  } catch (error) { next(error); }
});

adminRouter.post("/admin/challenge-proposals/:id/publish", async (req, res, next) => {
  try {
    await assertEventOperation("CHALLENGE_PROPOSAL");
    const { dbUser } = getAuthenticatedRequest(req);
    const params = PublishChallengeProposalParams.parse(req.params);
    const parsed = PublishChallengeProposalBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.message);
    const [proposal] = await db.select().from(challengeProposalsTable).where(and(eq(challengeProposalsTable.id, params.id), eq(challengeProposalsTable.eventId, eventId))).limit(1);
    if (!proposal) throw new HttpError(404, "Challenge proposal not found");
    if (proposal.status !== "APPROVED") throw new HttpError(409, "Only an explicitly approved proposal can be published");
    await validateTeamReferences(parsed.data.trackId, null);
     const [track] = await db.select().from(tracksTable).where(and(eq(tracksTable.id, parsed.data.trackId), eq(tracksTable.eventId, eventId))).limit(1);
    const slug = `${slugify(proposal.title)}-${proposal.id.slice(0, 8)}`;
    const published = await db.transaction(async (tx) => {
      const [challenge] = await tx.insert(challengesTable).values({
        id: randomUUID(),
        eventId,
        trackId: parsed.data.trackId,
        slug,
        title: proposal.title,
        shortProblem: proposal.shortDescription,
        difficulty: proposal.difficulty,
        skills: proposal.skillsRequired,
        technologies: proposal.recommendedTechnologies,
        status: "PUBLISHED",
        teamCount: 0,
        featured: false,
        mission: proposal.businessProblem,
        financialServicesProblem: proposal.financialServicesRelevance,
        technicalProblem: proposal.technicalProblem,
        whyItMatters: proposal.desiredOutcome,
        ecosystemAlignment: proposal.finosTechnologies.join(", "),
        existingWork: [proposal.relevantIssues, proposal.publicSyntheticDatasets].filter(Boolean).join("\n\n"),
        whatToBuild: proposal.expectedOpenSourceArtifact,
        minimumOutcome: proposal.desiredOutcome,
        stretchGoals: proposal.stretchGoals,
        starterRepositories: proposal.starterRepositories,
        requiredSkills: proposal.skillsRequired,
        expectedDeliverables: proposal.successCriteria,
        securityNotes: proposal.securityConsiderations,
        privacyNotes: proposal.privacyConsiderations,
        evaluationCriteria: proposal.successCriteria,
        mentorStatus: proposal.mentorAvailability,
        maintainerStatus: proposal.maintainerContact,
        submissionRequirements: [proposal.dependencies, proposal.continuationPathway].filter(Boolean),
      }).returning();
      await tx.update(challengeProposalsTable).set({ status: "PUBLISHED", trackId: parsed.data.trackId, publishedChallengeId: challenge.id, updatedAt: new Date() }).where(eq(challengeProposalsTable.id, proposal.id));
      return challenge;
    });
    await db.insert(auditLogsTable).values({ id: randomUUID(), eventId, action: "PUBLISH_CHALLENGE_PROPOSAL", entityType: "challenge_proposal", entityId: proposal.id, actorUserId: dbUser!.id, changes: sanitizeAuditChanges({ challengeId: published.id, trackId: parsed.data.trackId, trackName: track?.name }) });
    const response = proposalAdminResponse(await proposalWithOwner(proposal.id));
    res.json(PublishChallengeProposalResponse.parse(response));
  } catch (error) { next(error); }
});

adminRouter.get("/admin/teams", async (_req, res, next) => {
  try {
    const teams = await db.select().from(teamsTable).where(eq(teamsTable.eventId, eventId)).orderBy(desc(teamsTable.updatedAt));
    res.json(ListAdminTeamsResponse.parse(await Promise.all(teams.map((team) => teamDetail(team, "", false)))));
  } catch (error) { next(error); }
});

router.use(proposalRouter);
router.use(teamRouter);
router.use(adminRouter);

export default router;