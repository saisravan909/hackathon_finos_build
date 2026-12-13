import { integer, pgTable, text, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";

export const tracksTable = pgTable("tracks", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => ({
  eventIdUnique: unique("tracks_event_id_id_unique").on(table.eventId, table.id),
}));

export const insertTrackSchema = createInsertSchema(tracksTable);
export type Track = typeof tracksTable.$inferSelect;
export type InsertTrack = z.infer<typeof insertTrackSchema>;