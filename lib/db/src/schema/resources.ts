import { boolean, foreignKey, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { tracksTable } from "./tracks";
import { challengesTable } from "./challenges";

export const resourcesTable = pgTable("resources", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull(),
  trackId: text("track_id").references(() => tracksTable.id, {
    onDelete: "set null",
  }),
  challengeId: text("challenge_id").references(() => challengesTable.id, {
    onDelete: "set null",
  }),
  type: text("type").notNull(),
  featured: boolean("featured").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  isPublished: boolean("is_published").notNull().default(false),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("resources_event_id_id_unique").on(table.eventId, table.id),
  eventTrackForeignKey: foreignKey({
    name: "resources_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("set null"),
  eventChallengeForeignKey: foreignKey({
    name: "resources_event_challenge_fk",
    columns: [table.eventId, table.challengeId],
    foreignColumns: [challengesTable.eventId, challengesTable.id],
  }).onDelete("set null"),
}));

export const insertResourceSchema = createInsertSchema(resourcesTable);
export type Resource = typeof resourcesTable.$inferSelect;
export type InsertResource = z.infer<typeof insertResourceSchema>;