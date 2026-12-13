import {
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

export const registrationStatusEnum = pgEnum("registration_status", [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "WAITLISTED",
  "REJECTED",
  "CANCELLED",
  "CHECKED_IN",
]);

export const registrationsTable = pgTable("registrations", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  status: registrationStatusEnum("status").notNull().default("DRAFT"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  organization: text("organization"),
  role: text("role"),
  githubUsername: text("github_username"),
  skills: text("skills").array().notNull().default([]),
  areasOfInterest: text("areas_of_interest").array().notNull().default([]),
  preferredTracks: text("preferred_tracks").array().notNull().default([]),
  teamStatus: text("team_status"),
  attendanceMode: text("attendance_mode"),
  accessibilityNotes: text("accessibility_notes"),
  policyVersion: text("policy_version").notNull().default("2026-08-28"),
  policyAcknowledgements: jsonb("policy_acknowledgements")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({}),
  policiesAcceptedAt: timestamp("policies_accepted_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  decisionAt: timestamp("decision_at", { withTimezone: true }),
  decisionByUserId: text("decision_by_user_id").references(() => usersTable.id, { onDelete: "restrict" }),
  decisionReason: text("decision_reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}, (table) => ({
  eventUserUnique: uniqueIndex("registrations_event_user_unique_idx").on(table.eventId, table.userId),
}));

export const insertRegistrationSchema = createInsertSchema(registrationsTable);
export type Registration = typeof registrationsTable.$inferSelect;
export type InsertRegistration = z.infer<typeof insertRegistrationSchema>;