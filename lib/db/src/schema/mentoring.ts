import { boolean, foreignKey, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sql } from "drizzle-orm";
import { challengesTable } from "./challenges";
import { eventsTable } from "./events";
import { teamsTable } from "./teams";
import { usersTable } from "./users";

export const mentorContactVisibilityEnum = pgEnum("mentor_contact_visibility", ["PUBLIC", "PRIVATE"]);
export const mentorRequestStatusEnum = pgEnum("mentor_request_status", ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CANCELLED"]);
export const mentorRequestUrgencyEnum = pgEnum("mentor_request_urgency", ["LOW", "NORMAL", "HIGH", "URGENT"]);

export const mentorProfilesTable = pgTable("mentor_profiles", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  title: text("title").notNull(),
  organization: text("organization").notNull(),
  bio: text("bio").notNull(),
  expertise: text("expertise").array().notNull().default([]),
  finosTechnologies: text("finos_technologies").array().notNull().default([]),
  availableTimes: jsonb("available_times").$type<Array<{ label: string; value: string }>>().notNull().default([]),
  participationMode: text("participation_mode").notNull(),
  profileImageUrl: text("profile_image_url"),
  contactVisibility: mentorContactVisibilityEnum("contact_visibility").notNull().default("PRIVATE"),
  canViewOpenQueue: boolean("can_view_open_queue").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventUserUnique: uniqueIndex("mentor_profiles_event_user_idx").on(table.eventId, table.userId),
  eventIdUnique: unique("mentor_profiles_event_id_id_unique").on(table.eventId, table.id),
  eventIndex: index("mentor_profiles_event_idx").on(table.eventId),
}));

export const mentorRequestsTable = pgTable("mentor_requests", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  requesterUserId: text("requester_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
  challengeId: text("challenge_id").references(() => challengesTable.id, { onDelete: "set null" }),
  assignedMentorId: text("assigned_mentor_id").references(() => mentorProfilesTable.id, { onDelete: "set null" }),
  category: text("category").notNull(),
  shortSummary: text("short_summary").notNull(),
  detailedQuestion: text("detailed_question").notNull(),
  repositoryUrl: text("repository_url"),
  relevantIssueError: text("relevant_issue_error"),
  urgency: mentorRequestUrgencyEnum("urgency").notNull().default("NORMAL"),
  status: mentorRequestStatusEnum("status").notNull().default("OPEN"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventStatusIndex: index("mentor_requests_event_status_idx").on(table.eventId, table.status),
  oneOpenTeamRequest: uniqueIndex("mentor_requests_one_open_team_idx")
    .on(table.eventId, table.teamId)
    .where(sql`${table.status} = 'OPEN'`),
  mentorStatusIndex: index("mentor_requests_mentor_status_idx").on(table.assignedMentorId, table.status),
  requesterIndex: index("mentor_requests_requester_idx").on(table.requesterUserId),
  eventIdUnique: unique("mentor_requests_event_id_id_unique").on(table.eventId, table.id),
  eventTeamForeignKey: foreignKey({
    name: "mentor_requests_event_team_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teamsTable.eventId, teamsTable.id],
  }).onDelete("cascade"),
  eventChallengeForeignKey: foreignKey({
    name: "mentor_requests_event_challenge_fk",
    columns: [table.eventId, table.challengeId],
    foreignColumns: [challengesTable.eventId, challengesTable.id],
  }).onDelete("set null"),
  eventMentorForeignKey: foreignKey({
    name: "mentor_requests_event_mentor_fk",
    columns: [table.eventId, table.assignedMentorId],
    foreignColumns: [mentorProfilesTable.eventId, mentorProfilesTable.id],
  }).onDelete("set null"),
}));

export const onboardingChecklistItemsTable = pgTable("onboarding_checklist_items", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  description: text("description").notNull(),
  href: text("href"),
  sortOrder: integer("sort_order").notNull().default(0),
  required: boolean("required").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventKeyUnique: uniqueIndex("onboarding_items_event_key_idx").on(table.eventId, table.key),
  eventIdUnique: unique("onboarding_items_event_id_id_unique").on(table.eventId, table.id),
}));

export const onboardingChecklistCompletionsTable = pgTable("onboarding_checklist_completions", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  itemId: text("item_id").notNull().references(() => onboardingChecklistItemsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  participantItemUnique: uniqueIndex("onboarding_completions_participant_item_idx").on(table.eventId, table.itemId, table.userId),
  eventItemForeignKey: foreignKey({
    name: "onboarding_completions_event_item_fk",
    columns: [table.eventId, table.itemId],
    foreignColumns: [onboardingChecklistItemsTable.eventId, onboardingChecklistItemsTable.id],
  }).onDelete("cascade"),
}));

export const insertMentorProfileSchema = createInsertSchema(mentorProfilesTable);
export const insertMentorRequestSchema = createInsertSchema(mentorRequestsTable);
export const insertOnboardingChecklistItemSchema = createInsertSchema(onboardingChecklistItemsTable);
export const insertOnboardingChecklistCompletionSchema = createInsertSchema(onboardingChecklistCompletionsTable);
export type MentorProfile = typeof mentorProfilesTable.$inferSelect;
export type MentorRequest = typeof mentorRequestsTable.$inferSelect;
export type OnboardingChecklistItem = typeof onboardingChecklistItemsTable.$inferSelect;
export type OnboardingChecklistCompletion = typeof onboardingChecklistCompletionsTable.$inferSelect;
export type InsertMentorProfile = z.infer<typeof insertMentorProfileSchema>;
export type InsertMentorRequest = z.infer<typeof insertMentorRequestSchema>;