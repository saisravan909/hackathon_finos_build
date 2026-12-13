import {
  integer,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";

export const emailDeliveryStatusEnum = pgEnum("email_delivery_status", [
  "PENDING",
  "SENDING",
  "SENT",
  "FAILED",
]);

export const emailDeliveriesTable = pgTable("email_deliveries", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  dedupeKey: text("dedupe_key").notNull(),
  templateKey: text("template_key").notNull(),
  recipient: text("recipient").notNull(),
  subject: text("subject").notNull(),
  textBody: text("text_body").notNull(),
  htmlBody: text("html_body").notNull(),
  status: emailDeliveryStatusEnum("status").notNull().default("PENDING"),
  attempts: integer("attempts").notNull().default(0),
  providerMessageId: text("provider_message_id"),
  lastError: text("last_error"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}, (table) => ({
  dedupeUnique: uniqueIndex("email_deliveries_dedupe_key_idx").on(table.dedupeKey),
  eventStatusIndex: index("email_deliveries_event_status_idx").on(table.eventId, table.status),
}));

export const insertEmailDeliverySchema = createInsertSchema(emailDeliveriesTable);
export type EmailDelivery = typeof emailDeliveriesTable.$inferSelect;
export type InsertEmailDelivery = z.infer<typeof insertEmailDeliverySchema>;