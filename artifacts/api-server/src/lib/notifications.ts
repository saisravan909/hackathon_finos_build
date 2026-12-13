import { and, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  db,
  notificationsTable,
  teamMembersTable,
  judgeProfilesTable,
  registrationsTable,
  userRolesTable,
  type Notification,
} from "@workspace/db";
import {
  validateNotificationActionUrl,
  notificationTypes,
  type NotificationType,
} from "./notification-rules";
import { logger } from "./logger";

export type NotificationMetadata = Record<string, string | number | boolean | null>;

export type CreateNotificationInput = {
  eventId: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  dedupeKey: string;
  metadata?: NotificationMetadata;
};

function cleanText(value: string, label: string, maxLength: number): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    throw new Error(`${label} is invalid`);
  }
  return trimmed;
}

function cleanMetadata(metadata: NotificationMetadata | undefined): NotificationMetadata {
  if (!metadata) return {};
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([key]) => /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key))
      .slice(0, 20)
      .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 200) : value]),
  );
}

export function notificationResponse(notification: Notification) {
  return {
    id: notification.id,
    eventId: notification.eventId,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    actionUrl: notification.actionUrl,
    createdAt: notification.createdAt.toISOString(),
    readAt: notification.readAt?.toISOString() ?? null,
    archivedAt: notification.archivedAt?.toISOString() ?? null,
    metadata: notification.metadata,
  };
}

export async function createNotification(input: CreateNotificationInput): Promise<Notification | null> {
  try {
    const values = {
      id: randomUUID(),
      eventId: cleanText(input.eventId, "Notification event", 128),
      recipientUserId: cleanText(input.recipientUserId, "Notification recipient", 128),
      type: input.type,
      title: cleanText(input.title, "Notification title", 160),
      message: cleanText(input.message, "Notification message", 500),
      actionUrl: validateNotificationActionUrl(input.actionUrl),
      dedupeKey: cleanText(input.dedupeKey, "Notification dedupe key", 240),
      metadata: cleanMetadata(input.metadata),
    };
    const [created] = await db
      .insert(notificationsTable)
      .values(values)
      .onConflictDoNothing({
        target: [
          notificationsTable.eventId,
          notificationsTable.recipientUserId,
          notificationsTable.dedupeKey,
        ],
      })
      .returning();
    if (created) return created;
    const [existing] = await db
      .select()
      .from(notificationsTable)
      .where(and(
        eq(notificationsTable.eventId, values.eventId),
        eq(notificationsTable.recipientUserId, values.recipientUserId),
        eq(notificationsTable.dedupeKey, values.dedupeKey),
      ))
      .limit(1);
    return existing ?? null;
  } catch (error) {
    logger.error({
      err: error,
      eventId: input.eventId,
      recipientUserId: input.recipientUserId,
      type: input.type,
      dedupeKey: input.dedupeKey,
    }, "Notification creation failed");
    return null;
  }
}

export async function createNotifications(inputs: CreateNotificationInput[]): Promise<void> {
  for (const input of inputs) {
    await createNotification(input);
  }
}

export async function notifyEventParticipants(
  eventId: string,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    const participants = await db
      .select({ userId: registrationsTable.userId })
      .from(registrationsTable)
      .where(and(
        eq(registrationsTable.eventId, eventId),
        inArray(registrationsTable.status, ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "WAITLISTED", "CHECKED_IN"]),
      ));
    await createNotifications(participants.map(({ userId }) => ({
      ...notification,
      eventId,
      recipientUserId: userId,
    })));
  } catch (error) {
    logger.error({ err: error, eventId, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification participant fan-out failed");
  }
}

export async function notifyTeamMembers(
  eventId: string,
  teamId: string,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    const members = await db
      .select({ userId: teamMembersTable.userId })
      .from(teamMembersTable)
      .where(and(
        eq(teamMembersTable.eventId, eventId),
        eq(teamMembersTable.teamId, teamId),
        eq(teamMembersTable.active, true),
      ));
    await createNotifications(members.map(({ userId }) => ({
      ...notification,
      eventId,
      recipientUserId: userId,
    })));
  } catch (error) {
    logger.error({ err: error, eventId, teamId, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification team fan-out failed");
  }
}

export async function notifyTeamCaptain(
  eventId: string,
  teamId: string,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    const [captain] = await db
      .select({ userId: teamMembersTable.userId })
      .from(teamMembersTable)
      .where(and(
        eq(teamMembersTable.eventId, eventId),
        eq(teamMembersTable.teamId, teamId),
        eq(teamMembersTable.role, "CAPTAIN"),
        eq(teamMembersTable.active, true),
      ))
      .limit(1);
    if (captain) {
      await createNotification({
        ...notification,
        eventId,
        recipientUserId: captain.userId,
      });
    }
  } catch (error) {
    logger.error({ err: error, eventId, teamId, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification captain fan-out failed");
  }
}

export async function notifyUser(
  eventId: string,
  recipientUserId: string,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    await createNotification({
      ...notification,
      eventId,
      recipientUserId,
    });
  } catch (error) {
    logger.error({ err: error, eventId, recipientUserId, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification delivery failed");
  }
}

export async function notifyJudge(
  eventId: string,
  judgeProfileId: string,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    const [judge] = await db
      .select({ userId: judgeProfilesTable.userId })
      .from(judgeProfilesTable)
      .where(and(
        eq(judgeProfilesTable.eventId, eventId),
        eq(judgeProfilesTable.id, judgeProfileId),
      ))
      .limit(1);
    if (judge) {
      await createNotification({
        ...notification,
        eventId,
        recipientUserId: judge.userId,
      });
    }
  } catch (error) {
    logger.error({ err: error, eventId, judgeProfileId, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification judge delivery failed");
  }
}

export async function notifyEventRoles(
  eventId: string,
  roles: Array<"PARTICIPANT" | "TEAM_CAPTAIN" | "MENTOR" | "JUDGE" | "CHALLENGE_OWNER" | "ORGANIZER" | "ADMIN">,
  notification: Omit<CreateNotificationInput, "eventId" | "recipientUserId">,
): Promise<void> {
  try {
    const recipients = await db
      .select({ userId: userRolesTable.userId })
      .from(userRolesTable)
      .where(inArray(userRolesTable.role, roles));
    const uniqueUserIds = [...new Set(recipients.map(({ userId }) => userId))];
    await createNotifications(uniqueUserIds.map((recipientUserId) => ({
      ...notification,
      eventId,
      recipientUserId,
    })));
  } catch (error) {
    logger.error({ err: error, eventId, roles, type: notification.type, dedupeKey: notification.dedupeKey }, "Notification role fan-out failed");
  }
}

export async function listUserNotifications(
  eventId: string,
  recipientUserId: string,
  limit: number,
  offset: number,
) {
  const [items, [unread]] = await Promise.all([
    db
      .select()
      .from(notificationsTable)
      .where(and(
        eq(notificationsTable.eventId, eventId),
        eq(notificationsTable.recipientUserId, recipientUserId),
        notInArray(notificationsTable.type, [...notificationTypes]),
        sql`${notificationsTable.archivedAt} IS NULL`,
      ))
      .orderBy(desc(notificationsTable.createdAt), desc(notificationsTable.id))
      .limit(limit + 1)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)` })
      .from(notificationsTable)
      .where(and(
        eq(notificationsTable.eventId, eventId),
        eq(notificationsTable.recipientUserId, recipientUserId),
        notInArray(notificationsTable.type, [...notificationTypes]),
        sql`${notificationsTable.readAt} IS NULL`,
        sql`${notificationsTable.archivedAt} IS NULL`,
      )),
  ]);
  return {
    items: items.slice(0, limit),
    unreadCount: Number(unread.count),
    nextOffset: items.length > limit ? offset + limit : null,
  };
}