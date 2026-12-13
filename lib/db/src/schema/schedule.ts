import { check, foreignKey, pgEnum, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { tracksTable } from "./tracks";

export const scheduleStatusEnum = pgEnum("schedule_status", [
  "SCHEDULED",
  "DELAYED",
  "MOVED",
  "CANCELLED",
  "COMPLETE",
]);

export const scheduleItemsTable = pgTable("schedule_items", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  timezone: text("timezone").notNull(),
  location: text("location"),
  room: text("room"),
  type: text("type").notNull(),
  trackId: text("track_id").references(() => tracksTable.id, {
    onDelete: "set null",
  }),
  speaker: text("speaker"),
  livestreamUrl: text("livestream_url"),
  status: scheduleStatusEnum("status").notNull().default("SCHEDULED"),
}, (table) => ({
  eventIdUnique: unique("schedule_items_event_id_id_unique").on(table.eventId, table.id),
  endAfterStart: check("schedule_items_end_after_start_check", sql`${table.endsAt} > ${table.startsAt}`),
  eventTrackForeignKey: foreignKey({
    name: "schedule_items_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("set null"),
}));

export const insertScheduleItemSchema = createInsertSchema(scheduleItemsTable);
export type ScheduleItem = typeof scheduleItemsTable.$inferSelect;
export type InsertScheduleItem = z.infer<typeof insertScheduleItemSchema>;