import { check, index, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { usersTable } from "./users";

export const announcementTypeEnum = pgEnum("announcement_type", [
  "GENERAL",
  "IMPORTANT",
  "URGENT",
]);

export const announcementStatusEnum = pgEnum("announcement_status", [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

export const announcementsTable = pgTable("announcements", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  type: announcementTypeEnum("type").notNull().default("GENERAL"),
  title: text("title").notNull(),
  body: text("body").notNull(),
  publishAt: timestamp("publish_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  status: announcementStatusEnum("status").notNull().default("DRAFT"),
  createdByUserId: text("created_by_user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventPublishIndex: index("announcements_event_publish_idx").on(table.eventId, table.publishAt),
  statusIndex: index("announcements_status_idx").on(table.status),
  expiryAfterPublish: check("announcements_expiry_after_publish_check", sql`${table.expiresAt} IS NULL OR ${table.expiresAt} > ${table.publishAt}`),
}));

export const insertAnnouncementSchema = createInsertSchema(announcementsTable);
export type Announcement = typeof announcementsTable.$inferSelect;
export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;