import { and, desc, eq, inArray } from "drizzle-orm";
import {
  contributionsTable,
  db,
  eventsTable,
  judgingAssignmentPlansTable,
  judgingAssignmentsTable,
  judgeProfilesTable,
  submissionDeadlineConfigTable,
  submissionExtensionsTable,
  submissionsTable,
  teamMembersTable,
  teamsTable,
  usersTable,
} from "@workspace/db";
import { logger } from "./logger";
import { queueEventEmail, queueTeamEmail } from "./email";
import { notifyJudge } from "./notifications";
import { configuredEventId } from "./event-context";

const dayMs = 24 * 60 * 60 * 1000;
const eventId = configuredEventId();

function isWithinReminderWindow(now: Date, target: Date, windowDays: number): boolean {
  const remaining = target.getTime() - now.getTime();
  return remaining >= 0 && remaining <= windowDays * dayMs;
}

function dateLabel(value: Date): string {
  return value.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

async function effectiveSubmissionDeadline(submissionId: string, baseDeadline: Date | null): Promise<Date | null> {
  const [extension] = await db.select({ deadline: submissionExtensionsTable.newDeadlineAt })
    .from(submissionExtensionsTable)
    .where(and(
      eq(submissionExtensionsTable.eventId, eventId),
      eq(submissionExtensionsTable.submissionId, submissionId),
    ))
    .orderBy(desc(submissionExtensionsTable.newDeadlineAt));
  if (!baseDeadline) return extension?.deadline ?? null;
  if (!extension?.deadline) return baseDeadline;
  return extension.deadline.getTime() > baseDeadline.getTime() ? extension.deadline : baseDeadline;
}

async function dispatchDeadlineReminders(now: Date): Promise<number> {
  const [[config], [event]] = await Promise.all([
    db.select().from(submissionDeadlineConfigTable).where(eq(submissionDeadlineConfigTable.eventId, eventId)).limit(1),
    db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
  ]);
  const baseDeadline = config?.deadlineAt ?? event?.endsAt ?? null;
  if (!baseDeadline) return 0;
  const submissions = await db.select({ submission: submissionsTable, team: teamsTable })
    .from(submissionsTable)
    .innerJoin(teamsTable, and(
      eq(teamsTable.id, submissionsTable.teamId),
      eq(teamsTable.eventId, submissionsTable.eventId),
    ))
    .where(and(
      eq(submissionsTable.eventId, eventId),
      inArray(submissionsTable.status, ["DRAFT", "READY", "VALID", "INVALID"]),
      eq(submissionsTable.isPrimary, true),
    ));
  let sent = 0;
  for (const { submission, team } of submissions) {
    const deadline = await effectiveSubmissionDeadline(submission.id, baseDeadline);
    if (!deadline || !isWithinReminderWindow(now, deadline, 1)) continue;
    await queueTeamEmail({
      eventId,
      teamId: team.id,
      template: "deadline_reminder",
      dedupeKey: `deadline-reminder:${submission.id}:${deadline.toISOString()}`,
      context: { projectTitle: submission.projectTitle, deadlineDate: dateLabel(deadline), actionPath: "/dashboard" },
    });
    sent += 1;
  }
  return sent;
}

async function dispatchJudgingReminders(now: Date): Promise<number> {
  const [[event], [plan]] = await Promise.all([
    db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1),
    db.select().from(judgingAssignmentPlansTable).where(and(eq(judgingAssignmentPlansTable.eventId, eventId), eq(judgingAssignmentPlansTable.status, "PUBLISHED"))).limit(1),
  ]);
  if (!plan || !event?.endsAt || !isWithinReminderWindow(now, event.endsAt, 3)) return 0;
  const rows = await db.select({
    assignmentId: judgingAssignmentsTable.id,
    judgeProfileId: judgeProfilesTable.id,
    judgeName: judgeProfilesTable.name,
    email: usersTable.email,
  }).from(judgingAssignmentsTable)
    .innerJoin(judgeProfilesTable, and(
      eq(judgeProfilesTable.id, judgingAssignmentsTable.judgeProfileId),
      eq(judgeProfilesTable.eventId, judgingAssignmentsTable.eventId),
    ))
    .innerJoin(usersTable, eq(usersTable.id, judgeProfilesTable.userId))
    .where(and(
      eq(judgingAssignmentsTable.eventId, eventId),
      eq(judgingAssignmentsTable.planId, plan.id),
      inArray(judgingAssignmentsTable.status, ["ASSIGNED", "COMPLETED"]),
    ));
  const completed = await db.select({ assignmentId: judgingAssignmentsTable.id })
    .from(judgingAssignmentsTable)
    .where(and(
      eq(judgingAssignmentsTable.eventId, eventId),
      eq(judgingAssignmentsTable.planId, plan.id),
      eq(judgingAssignmentsTable.status, "COMPLETED"),
    ));
  const completedIds = new Set(completed.map((row) => row.assignmentId));
  const byJudge = new Map<string, { email: string; name: string; remaining: number }>();
  for (const row of rows) {
    const current = byJudge.get(row.judgeProfileId) ?? { email: row.email, name: row.judgeName, remaining: 0 };
    if (!completedIds.has(row.assignmentId)) current.remaining += 1;
    byJudge.set(row.judgeProfileId, current);
  }
  await Promise.all([...byJudge.entries()].filter(([, judge]) => judge.remaining > 0).map(async ([profileId, judge]) => {
    const dedupeKey = `judging-reminder:${plan.id}:${profileId}`;
    await queueEventEmail({
      eventId,
      template: "judging_reminder",
      to: judge.email,
      dedupeKey,
      context: { recipientName: judge.name, remainingAssignments: judge.remaining, actionPath: "/judge" },
    });
    await notifyJudge(eventId, profileId, {
      type: "JUDGING_REMINDER",
      title: "Judging deadline reminder",
      message: `You have ${judge.remaining} judging assignment${judge.remaining === 1 ? "" : "s"} still to complete.`,
      actionUrl: "/judge",
      dedupeKey,
      metadata: { planId: plan.id, remainingAssignments: judge.remaining },
    });
  }));
  return [...byJudge.values()].filter((judge) => judge.remaining > 0).length;
}

async function dispatchContributionReminders(now: Date): Promise<number> {
  const [event] = await db.select().from(eventsTable).where(eq(eventsTable.id, eventId)).limit(1);
  const contributions = await db.select({
    contribution: contributionsTable,
    submission: submissionsTable,
    team: teamsTable,
  }).from(contributionsTable)
    .innerJoin(submissionsTable, and(
      eq(submissionsTable.id, contributionsTable.submissionId),
      eq(submissionsTable.eventId, contributionsTable.eventId),
    ))
    .innerJoin(teamsTable, and(
      eq(teamsTable.id, submissionsTable.teamId),
      eq(teamsTable.eventId, submissionsTable.eventId),
    ))
    .where(and(eq(contributionsTable.eventId, eventId), eq(contributionsTable.checkpointPeriod, "30_DAY")));
  let sent = 0;
  for (const { contribution, submission, team } of contributions) {
    const target = contribution.checkpointDate
      ? new Date(`${contribution.checkpointDate}T00:00:00.000Z`)
      : event?.endsAt ? new Date(event.endsAt.getTime() + 30 * dayMs) : null;
    if (!target || !isWithinReminderWindow(now, target, 7)) continue;
    await queueTeamEmail({
      eventId,
      teamId: team.id,
      template: "contribution_30_day_reminder",
      dedupeKey: `contribution-30-day-reminder:${contribution.id}:${target.toISOString().slice(0, 10)}`,
      context: { projectTitle: submission.projectTitle, milestone: contribution.milestone, actionPath: `/projects/${submission.id}` },
    });
    sent += 1;
  }
  return sent;
}

export async function dispatchScheduledTransactionalEmails(now = new Date()): Promise<void> {
  try {
    const [deadline, judging, contribution] = await Promise.all([
      dispatchDeadlineReminders(now),
      dispatchJudgingReminders(now),
      dispatchContributionReminders(now),
    ]);
    logger.info({ deadline, judging, contribution }, "Transactional email reminder cycle complete");
  } catch (error) {
    logger.error({ err: error }, "Transactional email reminder cycle failed");
    throw error;
  }
}