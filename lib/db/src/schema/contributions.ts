import { date, foreignKey, index, pgEnum, pgTable, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { submissionsTable } from "./submissions";
import { usersTable } from "./users";

export const contributionDispositionEnum = pgEnum("contribution_disposition", [
  "PR_EXISTING_PROJECT",
  "ISSUE_EXISTING_PROJECT",
  "SPEC_CONTRIBUTION",
  "TECHNICAL_INCUBATION",
  "REFERENCE_IMPLEMENTATION",
  "DOCUMENTATION",
  "RESEARCH",
  "ARCHIVED",
]);

export const contributionStatusEnum = pgEnum("contribution_status", [
  "NOT_STARTED",
  "PLANNED",
  "IN_PROGRESS",
  "PR_OPEN",
  "UNDER_REVIEW",
  "MERGED",
  "COMPLETED",
  "ARCHIVED",
]);

export const contributionCheckpointPeriodEnum = pgEnum("contribution_checkpoint_period", [
  "30_DAY",
  "60_DAY",
  "90_DAY",
]);

export const contributionsTable = pgTable("contributions", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  disposition: contributionDispositionEnum("disposition").notNull(),
  status: contributionStatusEnum("status").notNull().default("NOT_STARTED"),
  checkpointPeriod: contributionCheckpointPeriodEnum("checkpoint_period").notNull(),
  owner: text("owner").notNull().default(""),
  targetProject: text("target_project").notNull().default(""),
  githubIssueUrl: text("github_issue_url"),
  githubPrUrl: text("github_pr_url"),
  milestone: text("milestone").notNull().default(""),
  notes: text("notes").notNull().default(""),
  checkpointDate: date("checkpoint_date", { mode: "string" }),
  updatedByUserId: text("updated_by_user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("contributions_event_id_id_unique").on(table.eventId, table.id),
  submissionCheckpointUnique: uniqueIndex("contributions_submission_checkpoint_unique_idx").on(table.eventId, table.submissionId, table.checkpointPeriod),
  eventIndex: index("contributions_event_id_idx").on(table.eventId),
  statusIndex: index("contributions_status_idx").on(table.status),
  eventSubmissionForeignKey: foreignKey({
    name: "contributions_event_submission_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissionsTable.eventId, submissionsTable.id],
  }).onDelete("cascade"),
}));

export const insertContributionSchema = createInsertSchema(contributionsTable);
export type Contribution = typeof contributionsTable.$inferSelect;
export type InsertContribution = z.infer<typeof insertContributionSchema>;