import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
  foreignKey,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { teamsTable } from "./teams";
import { tracksTable } from "./tracks";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

export const submissionStatusEnum = pgEnum("submission_status", [
  "DRAFT",
  "READY",
  "SUBMITTED",
  "VALIDATING",
  "VALID",
  "INVALID",
  "LATE",
  "WITHDRAWN",
  "LOCKED",
]);

export const validationCheckStatusEnum = pgEnum("validation_check_status", [
  "PASS",
  "FAIL",
  "WARN",
  "SKIPPED",
]);

export const submissionsTable = pgTable("submissions", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
  isPrimary: boolean("is_primary").notNull().default(true),
  status: submissionStatusEnum("status").notNull().default("DRAFT"),
  projectTitle: text("project_title").notNull().default(""),
  trackId: text("track_id").references(() => tracksTable.id, { onDelete: "set null" }),
  challengeId: text("challenge_id").references(() => challengesTable.id, { onDelete: "set null" }),
  problemStatement: text("problem_statement").notNull().default(""),
  solutionSummary: text("solution_summary").notNull().default(""),
  technicalArchitecture: text("technical_architecture").notNull().default(""),
  repositoryUrl: text("repository_url").notNull().default(""),
  demoUrl: text("demo_url"),
  documentationUrl: text("documentation_url"),
  technologies: text("technologies").array().notNull().default([]),
  aiUsage: text("ai_usage").notNull().default(""),
  preExistingComponents: text("pre_existing_components").notNull().default(""),
  hackathonWork: text("hackathon_work").notNull().default(""),
  securityPrivacyConsiderations: text("security_privacy_considerations").notNull().default(""),
  limitations: text("limitations").notNull().default(""),
  contributionTarget: text("contribution_target").notNull().default(""),
  finosIssuePrUrl: text("finos_issue_pr_url"),
  thirtyDayMilestone: text("thirty_day_milestone").notNull().default(""),
  architectureDiagramUrl: text("architecture_diagram_url"),
  screenshotUrls: text("screenshot_urls").array().notNull().default([]),
  validationSummary: text("validation_summary"),
  unlockedUntil: timestamp("unlocked_until", { withTimezone: true }),
  unlockedByUserId: text("unlocked_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  unlockReason: text("unlock_reason"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("submissions_event_id_id_unique").on(table.eventId, table.id),
  primaryTeamUnique: uniqueIndex("submissions_one_primary_team_idx").on(table.eventId, table.teamId).where(sql`${table.isPrimary} = true`),
  repositoryUnique: uniqueIndex("submissions_repository_url_unique_idx").on(table.eventId, sql`lower(${table.repositoryUrl})`).where(sql`${table.repositoryUrl} <> ''`),
  eventIndex: index("submissions_event_id_idx").on(table.eventId),
  statusIndex: index("submissions_status_idx").on(table.status),
  eventTeamForeignKey: foreignKey({
    name: "submissions_event_team_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teamsTable.eventId, teamsTable.id],
  }).onDelete("cascade"),
  eventTrackForeignKey: foreignKey({
    name: "submissions_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("set null"),
  eventChallengeForeignKey: foreignKey({
    name: "submissions_event_challenge_fk",
    columns: [table.eventId, table.challengeId],
    foreignColumns: [challengesTable.eventId, challengesTable.id],
  }).onDelete("set null"),
}));

export const submissionValidationChecksTable = pgTable("submission_validation_checks", {
  id: text("id").primaryKey(),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  checkKey: text("check_key").notNull(),
  status: validationCheckStatusEnum("status").notNull(),
  message: text("message").notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  submissionCheckUnique: uniqueIndex("submission_validation_checks_unique_idx").on(table.submissionId, table.checkKey),
}));

export const submissionDeadlineConfigTable = pgTable("submission_deadline_config", {
  eventId: text("event_id").primaryKey().references(() => eventsTable.id, { onDelete: "cascade" }),
  deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  timezone: text("timezone").notNull().default("America/New_York"),
  lockAtDeadline: boolean("lock_at_deadline").notNull().default(true),
  markIncompleteLate: boolean("mark_incomplete_late").notNull().default(true),
  allowLateSubmissions: boolean("allow_late_submissions").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const submissionExtensionsTable = pgTable("submission_extensions", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  newDeadlineAt: timestamp("new_deadline_at", { withTimezone: true }).notNull(),
  reason: text("reason").notNull(),
  grantedByUserId: text("granted_by_user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  submissionIndex: index("submission_extensions_submission_id_idx").on(table.submissionId),
  eventSubmissionForeignKey: foreignKey({
    name: "submission_extensions_event_submission_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissionsTable.eventId, submissionsTable.id],
  }).onDelete("cascade"),
}));

export const insertSubmissionSchema = createInsertSchema(submissionsTable);
export const insertSubmissionValidationCheckSchema = createInsertSchema(submissionValidationChecksTable);
export const insertSubmissionDeadlineConfigSchema = createInsertSchema(submissionDeadlineConfigTable);
export const insertSubmissionExtensionSchema = createInsertSchema(submissionExtensionsTable);

export type Submission = typeof submissionsTable.$inferSelect;
export type SubmissionValidationCheck = typeof submissionValidationChecksTable.$inferSelect;
export type SubmissionDeadlineConfig = typeof submissionDeadlineConfigTable.$inferSelect;
export type SubmissionExtension = typeof submissionExtensionsTable.$inferSelect;
export type InsertSubmission = z.infer<typeof insertSubmissionSchema>;