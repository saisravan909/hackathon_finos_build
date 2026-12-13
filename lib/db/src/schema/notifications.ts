import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { usersTable } from "./users";

export const notificationTypeEnum = pgEnum("notification_type", [
  "REGISTRATION_SUBMITTED",
  "REGISTRATION_APPROVED",
  "REGISTRATION_WAITLISTED",
  "REGISTRATION_REJECTED",
  "TEAM_INVITATION",
  "TEAM_JOIN_REQUEST",
  "TEAM_JOIN_ACCEPTED",
  "CHALLENGE_PROPOSAL_SUBMITTED",
  "CHALLENGE_NEEDS_CHANGES",
  "CHALLENGE_APPROVED",
  "MENTOR_ASSIGNED",
  "MENTOR_REQUEST_UPDATED",
  "SUBMISSION_RECEIVED",
  "SUBMISSION_VALIDATION_ISSUE",
  "JUDGE_ASSIGNMENT",
  "JUDGING_REMINDER",
  "RESULTS_PUBLISHED",
  "CONTRIBUTION_CHECKPOINT",
  "SCHEDULE_UPDATED",
  "ANNOUNCEMENT_PUBLISHED",
]);

export const notificationsTable = pgTable("notifications", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  recipientUserId: text("recipient_user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  type: notificationTypeEnum("type").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  actionUrl: text("action_url"),
  dedupeKey: text("dedupe_key").notNull(),
  metadata: jsonb("metadata")
    .$type<Record<string, string | number | boolean | null>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  readAt: timestamp("read_at", { withTimezone: true }),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}, (table) => ({
  recipientDedupeUnique: uniqueIndex("notifications_recipient_dedupe_idx")
    .on(table.eventId, table.recipientUserId, table.dedupeKey),
  recipientCreatedIndex: index("notifications_recipient_created_idx")
    .on(table.eventId, table.recipientUserId, table.createdAt),
  recipientUnreadIndex: index("notifications_recipient_unread_idx")
    .on(table.eventId, table.recipientUserId, table.readAt),
}));

export const insertNotificationSchema = createInsertSchema(notificationsTable);
export type Notification = typeof notificationsTable.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;