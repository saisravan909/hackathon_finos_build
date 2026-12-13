import { and, asc, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  eventConfigsTable,
  eventsTable,
  challengesTable,
  resourcesTable,
  mentorProfilesTable,
  scheduleItemsTable,
  tracksTable,
  submissionsTable,
  teamsTable,
  announcementsTable,
  contributionsTable,
  judgingAwardsTable,
  judgingReviewsTable,
  submissionDeadlineConfigTable,
} from "@workspace/db";
import {
  GetPublicChallengeParams,
  GetPublicChallengeResponse,
  GetPublicEventResponse,
  GetPublicHomeResponse,
  ListPublicChallengesQueryParams,
  ListPublicChallengesResponse,
  ListPublicMentorsResponse,
  ListPublicProjectsResponse,
  ListPublicResourcesQueryParams,
  ListPublicResourcesResponse,
  ListPublicScheduleResponse,
  ListPublicTeamsResponse,
  ListPublicAnnouncementsResponse,
  GetPublicProjectParams,
  GetPublicProjectResponse,
} from "@workspace/api-zod";
import { getPublicTeams } from "./collaboration";
import { effectiveEventAvailability, publicHomeMode, publicResultStatus, PUBLIC_RESULT_SUBMISSION_STATUSES } from "./event-rules";
import { configuredEventId } from "../lib/event-context";

const router: IRouter = Router();
const eventId = configuredEventId();

const lifecycle = [
  {
    label: "Challenge",
    description: "Start with a shared financial-services problem worth solving.",
  },
  {
    label: "Team",
    description: "Bring together the technical and domain skills to move it forward.",
  },
  {
    label: "Build",
    description: "Create a working, reproducible implementation in the open.",
  },
  {
    label: "Demonstrate",
    description: "Show the workflow, controls, trade-offs, and evidence.",
  },
  {
    label: "Contribute",
    description: "Turn the strongest ideas into useful open-source artifacts.",
  },
  {
    label: "Continue",
    description: "Track the next milestone beyond the event.",
  },
];

const faqs = [
  {
    question: "Who is the Build Lab for?",
    answer:
      "Engineers, architects, operators, researchers, maintainers, and financial-services practitioners who want to improve shared open infrastructure.",
  },
  {
    question: "Do I need to use a FINOS project?",
    answer:
      "No. FINOS projects and standards may be relevant to some challenges, but every challenge brief describes its own technical and contribution expectations.",
  },
  {
    question: "Can I use AI tools?",
    answer:
      "AI tools may be used where permitted by the event policy. Participants should document how they were used and must not submit credentials or sensitive data.",
  },
  {
    question: "What makes a strong submission?",
    answer:
      "A strong submission is reproducible, clearly documented, relevant to financial services, explicit about controls and limitations, and useful beyond the event.",
  },
];

const ecosystemTechnologies = [
  "AIGF",
  "CALM",
  "CCC",
  "CDM",
  "FDC3",
  "Fluxnova",
  "MCP",
  "OpenTelemetry",
];

async function getEventData() {
  const [event, config] = await Promise.all([
    db.select().from(eventsTable).where(eq(eventsTable.id, eventId)),
    db
      .select()
      .from(eventConfigsTable)
      .where(eq(eventConfigsTable.eventId, eventId)),
  ]);

  return { event: event[0], config: config[0] };
}

async function getTracks() {
  return db
    .select()
    .from(tracksTable)
    .where(eq(tracksTable.eventId, eventId))
    .orderBy(asc(tracksTable.sortOrder));
}

async function getChallenges() {
  return db
    .select()
    .from(challengesTable)
    .where(eq(challengesTable.eventId, eventId));
}

async function getResources() {
  return db
    .select()
    .from(resourcesTable)
    .where(and(eq(resourcesTable.eventId, eventId), eq(resourcesTable.isPublished, true), isNull(resourcesTable.archivedAt)))
    .orderBy(asc(resourcesTable.sortOrder), asc(resourcesTable.title));
}

async function getVisibleAnnouncements() {
  const now = new Date();
  return db
    .select()
    .from(announcementsTable)
    .where(and(
      eq(announcementsTable.eventId, eventId),
      eq(announcementsTable.status, "PUBLISHED"),
      lte(announcementsTable.publishAt, now),
      or(isNull(announcementsTable.expiresAt), gt(announcementsTable.expiresAt, now)),
    ))
    .orderBy(desc(announcementsTable.publishAt));
}

function publicAnnouncement(item: typeof announcementsTable.$inferSelect) {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    publishAt: item.publishAt,
    expiresAt: item.expiresAt,
  };
}

async function getPublicProjectRows() {
  return db
    .select({
      submission: submissionsTable,
      team: teamsTable,
      track: tracksTable,
      challenge: challengesTable,
      review: judgingReviewsTable,
      award: judgingAwardsTable,
    })
    .from(submissionsTable)
    .innerJoin(teamsTable, and(eq(teamsTable.id, submissionsTable.teamId), eq(teamsTable.eventId, submissionsTable.eventId)))
    .leftJoin(tracksTable, and(eq(tracksTable.id, submissionsTable.trackId), eq(tracksTable.eventId, submissionsTable.eventId)))
    .leftJoin(challengesTable, and(eq(challengesTable.id, submissionsTable.challengeId), eq(challengesTable.eventId, submissionsTable.eventId)))
    .leftJoin(judgingReviewsTable, and(eq(judgingReviewsTable.submissionId, submissionsTable.id), eq(judgingReviewsTable.eventId, submissionsTable.eventId)))
    .leftJoin(
      judgingAwardsTable,
      and(
        eq(judgingAwardsTable.submissionId, submissionsTable.id),
        eq(judgingAwardsTable.status, "CONFIRMED"),
        eq(judgingAwardsTable.eventId, eventId),
      ),
    )
    .where(and(
      eq(submissionsTable.eventId, eventId),
      eq(submissionsTable.isPrimary, true),
      inArray(submissionsTable.status, PUBLIC_RESULT_SUBMISSION_STATUSES),
    ))
    .orderBy(asc(submissionsTable.projectTitle));
}

async function contributionFor(submissionId: string) {
  const rows = await db
    .select()
    .from(contributionsTable)
    .where(and(eq(contributionsTable.eventId, eventId), eq(contributionsTable.submissionId, submissionId)))
    .orderBy(desc(contributionsTable.updatedAt));
  return rows[0] ?? null;
}

function projectResponse(row: Awaited<ReturnType<typeof getPublicProjectRows>>[number], contribution: typeof contributionsTable.$inferSelect | null) {
  const { submission, team, track, challenge, review, award } = row;
  return {
    id: submission.id,
    title: submission.projectTitle,
    teamName: team.name,
    challengeSlug: challenge?.slug ?? null,
    challengeTitle: challenge?.title ?? null,
    trackSlug: track?.slug ?? null,
    trackName: track?.name ?? null,
    summary: submission.solutionSummary,
    architecture: submission.technicalArchitecture,
    repositoryUrl: submission.repositoryUrl,
    demoUrl: submission.demoUrl,
    technologies: submission.technologies,
    screenshots: submission.screenshotUrls,
    award: award?.label ?? null,
    resultStatus: publicResultStatus(review?.status),
    contributionState: contribution?.status ?? (submission.contributionTarget.trim() ? "PLANNED" : "NOT_STARTED"),
    nextMilestone: contribution?.milestone.trim() || submission.thirtyDayMilestone.trim() || null,
  };
}

function toPublicEvent(
  event: typeof eventsTable.$inferSelect,
  config: typeof eventConfigsTable.$inferSelect,
) {
  const brandMode =
    config.brandMode === "official" ? "official" : "independent";
  const availability = effectiveEventAvailability(event.state, config);
  return {
    id: event.id,
    name: event.name,
    tagline: event.tagline,
    brandMode,
    independenceNotice: config.independenceNotice,
    branding: config.branding,
    state: event.state,
    startsAt: event.startsAt?.toISOString() ?? null,
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    location: event.location,
    format: event.format,
    ...availability,
    supportContact: config.supportContact,
    socialLinks: config.socialLinks,
  };
}

function toPublicResource(
  resource: typeof resourcesTable.$inferSelect,
  trackSlug?: string | null,
  challengeSlug?: string | null,
) {
  return {
    id: resource.id,
    title: resource.title,
    description: resource.description,
    url: resource.url,
    category: resource.category,
    trackSlug: trackSlug ?? null,
    challengeSlug: challengeSlug ?? null,
    type: resource.type,
    featured: resource.featured,
  };
}

function toChallengeSummary(
  challenge: typeof challengesTable.$inferSelect,
  track: typeof tracksTable.$inferSelect,
) {
  return {
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    shortProblem: challenge.shortProblem,
    trackSlug: track.slug,
    trackName: track.name,
    difficulty: challenge.difficulty,
    skills: challenge.skills,
    technologies: challenge.technologies,
    status: challenge.status,
    teamCount: challenge.teamCount,
    featured: challenge.featured,
  };
}

function toChallengeDetail(
  challenge: typeof challengesTable.$inferSelect,
  track: typeof tracksTable.$inferSelect,
  resources: Array<typeof resourcesTable.$inferSelect>,
) {
  return {
    ...toChallengeSummary(challenge, track),
    mission: challenge.mission,
    financialServicesProblem: challenge.financialServicesProblem,
    technicalProblem: challenge.technicalProblem,
    whyItMatters: challenge.whyItMatters,
    ecosystemAlignment: challenge.ecosystemAlignment,
    existingWork: challenge.existingWork,
    whatToBuild: challenge.whatToBuild,
    minimumOutcome: challenge.minimumOutcome,
    stretchGoals: challenge.stretchGoals,
    resources: resources
      .filter((resource) => resource.challengeId === challenge.id)
      .map((resource) => toPublicResource(resource, track.slug, challenge.slug)),
    starterRepositories: challenge.starterRepositories,
    requiredSkills: challenge.requiredSkills,
    expectedDeliverables: challenge.expectedDeliverables,
    securityNotes: challenge.securityNotes,
    privacyNotes: challenge.privacyNotes,
    evaluationCriteria: challenge.evaluationCriteria,
    mentorStatus: challenge.mentorStatus,
    maintainerStatus: challenge.maintainerStatus,
    submissionRequirements: challenge.submissionRequirements,
  };
}

router.get("/public/home", async (_req, res): Promise<void> => {
  const [{ event, config }, tracks, challenges, resources, schedule, announcements, deadlineRows, projectRows] = await Promise.all([
    getEventData(),
    getTracks(),
    getChallenges(),
    getResources(),
    db.select().from(scheduleItemsTable).where(eq(scheduleItemsTable.eventId, eventId)).orderBy(asc(scheduleItemsTable.startsAt)),
    getVisibleAnnouncements(),
    db.select({ deadlineAt: submissionDeadlineConfigTable.deadlineAt }).from(submissionDeadlineConfigTable).where(eq(submissionDeadlineConfigTable.eventId, eventId)).limit(1),
    getPublicProjectRows(),
  ]);

  if (!event || !config) {
    res.status(503).json({ error: "Public event configuration is unavailable" });
    return;
  }

  const trackById = new Map(tracks.map((track) => [track.id, track]));
  const publicTracks = tracks.map((track) => ({
    id: track.id,
    slug: track.slug,
    name: track.name,
    description: track.description,
    challengeCount: challenges.filter(
      (challenge) =>
        challenge.trackId === track.id && challenge.status === "PUBLISHED",
    ).length,
  }));

  const publicChallenges = challenges
    .filter((challenge) => challenge.status === "PUBLISHED")
    .map((challenge) => {
      const track = trackById.get(challenge.trackId);
      return track ? toChallengeSummary(challenge, track) : null;
    })
    .filter((challenge): challenge is NonNullable<typeof challenge> => !!challenge);

  const scheduleWithTrack = schedule.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    startsAt: item.startsAt.toISOString(),
    endsAt: item.endsAt.toISOString(),
    timezone: item.timezone,
    location: item.location,
    room: item.room,
    type: item.type,
    trackSlug: trackById.get(item.trackId ?? "")?.slug ?? null,
    speaker: item.speaker,
    livestreamUrl: item.livestreamUrl,
    status: item.status,
  }));
  const now = new Date();
  const currentSession = scheduleWithTrack.find((item) => item.status !== "CANCELLED" && new Date(item.startsAt) <= now && new Date(item.endsAt) >= now) ?? null;
  const nextSession = scheduleWithTrack.find((item) => item.status !== "CANCELLED" && new Date(item.startsAt) > now) ?? null;
  const contributions = await Promise.all(projectRows.map((row) => contributionFor(row.submission.id)));
  const publicProjects = projectRows.map((row, index) => projectResponse(row, contributions[index]));
  const results = ["RESULTS", "CONTRIBUTION", "ARCHIVED"].includes(event.state)
    ? {
        awardRecipients: publicProjects.filter((project) => project.award).map(({ id, title, teamName, trackName, award, repositoryUrl, demoUrl, contributionState }) => ({ id, title, teamName, trackName, award, repositoryUrl, demoUrl, contributionState })),
        finalists: publicProjects.filter((project) => project.resultStatus === "FINALIST" || project.resultStatus === "WINNER").map(({ id, title, teamName, trackName, award, repositoryUrl, demoUrl, contributionState }) => ({ id, title, teamName, trackName, award, repositoryUrl, demoUrl, contributionState })),
        validProjectCount: publicProjects.length,
      }
    : null;
  const response = {
    event: toPublicEvent(event, config),
    tracks: publicTracks,
    featuredChallenges: publicChallenges.filter((challenge) => challenge.featured),
    featuredResources: resources
      .filter((resource) => resource.featured)
      .map((resource) => toPublicResource(resource)),
    ecosystemTechnologies,
    lifecycle,
    faqs,
    mode: publicHomeMode(event.state),
    currentSession,
    nextSession,
    submissionDeadlineAt: deadlineRows[0]?.deadlineAt ?? null,
    announcements: announcements.map(publicAnnouncement),
    results,
  };

  res.json(GetPublicHomeResponse.parse(response));
});

router.get("/public/event", async (_req, res): Promise<void> => {
  const { event, config } = await getEventData();

  if (!event || !config) {
    res.status(503).json({ error: "Public event configuration is unavailable" });
    return;
  }

  res.json(GetPublicEventResponse.parse(toPublicEvent(event, config)));
});

router.get("/public/tracks", async (_req, res): Promise<void> => {
  const [tracks, challenges] = await Promise.all([getTracks(), getChallenges()]);
  const response = tracks.map((track) => ({
    id: track.id,
    slug: track.slug,
    name: track.name,
    description: track.description,
    challengeCount: challenges.filter(
      (challenge) =>
        challenge.trackId === track.id && challenge.status === "PUBLISHED",
    ).length,
  }));

  res.json(response);
});

router.get("/public/challenges", async (req, res): Promise<void> => {
  const parsed = ListPublicChallengesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tracks, challenges] = await Promise.all([getTracks(), getChallenges()]);
  const trackById = new Map(tracks.map((track) => [track.id, track]));
  const params = parsed.data;
  const requestedSkills = params.skills
    ? params.skills.split(",").map((skill) => skill.trim().toLowerCase())
    : [];

  const response = challenges
    .filter((challenge) => challenge.status === "PUBLISHED")
    .filter((challenge) => !params.status || challenge.status === params.status)
    .filter((challenge) => !params.difficulty || challenge.difficulty === params.difficulty)
    .filter((challenge) => !params.track || challenge.trackId === params.track || trackById.get(challenge.trackId)?.slug === params.track)
    .filter((challenge) => !params.technology || challenge.technologies.some((technology) => technology.toLowerCase() === params.technology?.toLowerCase()))
    .filter((challenge) => requestedSkills.length === 0 || requestedSkills.every((skill) => challenge.skills.some((item) => item.toLowerCase() === skill)))
    .map((challenge) => {
      const track = trackById.get(challenge.trackId);
      return track ? toChallengeSummary(challenge, track) : null;
    })
    .filter((challenge): challenge is NonNullable<typeof challenge> => !!challenge);

  res.json(ListPublicChallengesResponse.parse(response));
});

router.get("/public/challenges/:slug", async (req, res): Promise<void> => {
  const parsed = GetPublicChallengeParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [challenge] = await db
    .select()
    .from(challengesTable)
    .where(
      and(
        eq(challengesTable.eventId, eventId),
        eq(challengesTable.slug, parsed.data.slug),
        eq(challengesTable.status, "PUBLISHED"),
      ),
    );

  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }

  const [track] = await db
    .select()
    .from(tracksTable)
    .where(and(eq(tracksTable.id, challenge.trackId), eq(tracksTable.eventId, challenge.eventId)));
  if (!track) {
    res.status(404).json({ error: "Challenge track not found" });
    return;
  }

  const resources = await getResources();
  res.json(
    GetPublicChallengeResponse.parse(
      toChallengeDetail(challenge, track, resources),
    ),
  );
});

router.get("/public/resources", async (req, res): Promise<void> => {
  const parsed = ListPublicResourcesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [resources, tracks, challenges] = await Promise.all([
    getResources(),
    getTracks(),
    getChallenges(),
  ]);
  const tracksById = new Map(tracks.map((track) => [track.id, track.slug]));
  const challengesById = new Map(
    challenges.map((challenge) => [challenge.id, challenge.slug]),
  );

  const response = resources
    .filter((resource) => !parsed.data.category || resource.category === parsed.data.category)
    .filter((resource) => !parsed.data.track || tracksById.get(resource.trackId ?? "") === parsed.data.track)
    .filter((resource) => parsed.data.featured === undefined || resource.featured === parsed.data.featured)
    .map((resource) =>
      toPublicResource(
        resource,
        tracksById.get(resource.trackId ?? ""),
        challengesById.get(resource.challengeId ?? ""),
      ),
    );

  res.json(ListPublicResourcesResponse.parse(response));
});

router.get("/public/schedule", async (_req, res): Promise<void> => {
  const [schedule, tracks] = await Promise.all([
    db.select().from(scheduleItemsTable).where(eq(scheduleItemsTable.eventId, eventId)).orderBy(asc(scheduleItemsTable.startsAt)),
    getTracks(),
  ]);
  const trackById = new Map(tracks.map((track) => [track.id, track.slug]));

  res.json(
    ListPublicScheduleResponse.parse(
      schedule.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        startsAt: item.startsAt.toISOString(),
        endsAt: item.endsAt.toISOString(),
        timezone: item.timezone,
        location: item.location,
        room: item.room,
        type: item.type,
        trackSlug: trackById.get(item.trackId ?? "") ?? null,
        speaker: item.speaker,
        livestreamUrl: item.livestreamUrl,
        status: item.status,
      })),
    ),
  );
});

router.get("/public/announcements", async (_req, res): Promise<void> => {
  const announcements = await getVisibleAnnouncements();
  res.json(ListPublicAnnouncementsResponse.parse(announcements.map(publicAnnouncement)));
});

router.get("/public/teams", async (req, res): Promise<void> => {
  const params = {
    track: typeof req.query.track === "string" ? req.query.track : undefined,
    challenge: typeof req.query.challenge === "string" ? req.query.challenge : undefined,
    skill: typeof req.query.skill === "string" ? req.query.skill : undefined,
    spaceAvailable: typeof req.query.spaceAvailable === "string" ? req.query.spaceAvailable === "true" : undefined,
    participationMode: typeof req.query.participationMode === "string" ? req.query.participationMode : undefined,
    timezone: typeof req.query.timezone === "string" ? req.query.timezone : undefined,
  };
  res.json(ListPublicTeamsResponse.parse(await getPublicTeams(params)));
});

router.get("/public/mentors", async (_req, res): Promise<void> => {
  const profiles = await db
    .select()
    .from(mentorProfilesTable)
    .where(and(eq(mentorProfilesTable.eventId, eventId), eq(mentorProfilesTable.isPublished, true), eq(mentorProfilesTable.contactVisibility, "PUBLIC")))
    .orderBy(asc(mentorProfilesTable.name));
  res.json(ListPublicMentorsResponse.parse(profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    title: profile.title,
    organization: profile.organization,
    bio: profile.bio,
    expertise: profile.expertise,
    finosTechnologies: profile.finosTechnologies,
    availableTimes: profile.availableTimes,
    participationMode: profile.participationMode,
    profileImageUrl: profile.profileImageUrl,
    contactVisibility: profile.contactVisibility,
  }))));
});

router.get("/public/projects", async (_req, res): Promise<void> => {
  const { event } = await getEventData();

  if (!event || !["RESULTS", "CONTRIBUTION", "ARCHIVED"].includes(event.state)) {
    res.json(ListPublicProjectsResponse.parse([]));
    return;
  }

  const rows = await getPublicProjectRows();
  const contributions = await Promise.all(rows.map((row) => contributionFor(row.submission.id)));
  res.json(ListPublicProjectsResponse.parse(rows.map((row, index) => projectResponse(row, contributions[index]))));
});

router.get("/public/projects/:id", async (req, res): Promise<void> => {
  const params = GetPublicProjectParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const { event } = await getEventData();
  if (!event || !["RESULTS", "CONTRIBUTION", "ARCHIVED"].includes(event.state)) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await getPublicProjectRows();
  const row = rows.find((item) => item.submission.id === params.data.id);
  if (!row) { res.status(404).json({ error: "Project not found" }); return; }
  const contribution = await contributionFor(row.submission.id);
  const project = projectResponse(row, contribution);
  res.json(GetPublicProjectResponse.parse({
    ...project,
    documentationUrl: row.submission.documentationUrl,
    problemStatement: row.submission.problemStatement,
    contributionDisposition: contribution?.disposition ?? null,
    nextMilestone: project.nextMilestone,
  }));
});

export default router;