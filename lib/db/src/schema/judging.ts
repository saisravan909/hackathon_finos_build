import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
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
import { usersTable } from "./users";
import { submissionsTable } from "./submissions";
import { tracksTable } from "./tracks";

export const judgingPlanStatusEnum = pgEnum("judging_plan_status", ["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const judgingAssignmentStatusEnum = pgEnum("judging_assignment_status", ["ASSIGNED", "CONFLICT", "COMPLETED", "REVOKED"]);
export const judgingScoreStatusEnum = pgEnum("judging_score_status", ["DRAFT", "SUBMITTED", "REOPENED"]);
export const judgingReviewStatusEnum = pgEnum("judging_review_status", ["ELIGIBLE", "UNDER_REVIEW", "FINALIST", "WINNER", "NOT_SELECTED"]);
export const judgingAwardStatusEnum = pgEnum("judging_award_status", ["DRAFT", "CONFIRMED"]);

export const judgingConfigTable = pgTable("judging_config", {
  eventId: text("event_id").primaryKey().references(() => eventsTable.id, { onDelete: "cascade" }),
  judgesPerSubmission: integer("judges_per_submission").notNull().default(3),
  outlierThreshold: real("outlier_threshold").notNull().default(20),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const judgeProfilesTable = pgTable("judge_profiles", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  organization: text("organization").notNull().default(""),
  title: text("title").notNull().default(""),
  expertise: text("expertise").array().notNull().default([]),
  tracks: text("tracks").array().notNull().default([]),
  conflictOrganizations: text("conflict_organizations").array().notNull().default([]),
  conflictTeamsProjects: text("conflict_teams_projects").array().notNull().default([]),
  availability: text("availability").notNull().default(""),
  conflictDeclared: boolean("conflict_declared").notNull().default(false),
  conflictDeclaredAt: timestamp("conflict_declared_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventUserUnique: uniqueIndex("judge_profiles_event_user_unique_idx").on(table.eventId, table.userId),
  eventIdUnique: unique("judge_profiles_event_id_id_unique").on(table.eventId, table.id),
  eventIndex: index("judge_profiles_event_id_idx").on(table.eventId),
}));

export const judgingAssignmentPlansTable = pgTable("judging_assignment_plans", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  status: judgingPlanStatusEnum("status").notNull().default("DRAFT"),
  generatedByUserId: text("generated_by_user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
  reviewedByUserId: text("reviewed_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  targetJudgesPerSubmission: integer("target_judges_per_submission").notNull().default(3),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  eventIndex: index("judging_assignment_plans_event_id_idx").on(table.eventId),
  eventIdUnique: unique("judging_assignment_plans_event_id_id_unique").on(table.eventId, table.id),
}));

export const judgingAssignmentsTable = pgTable("judging_assignments", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull().references(() => judgingAssignmentPlansTable.id, { onDelete: "cascade" }),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  judgeProfileId: text("judge_profile_id").notNull().references(() => judgeProfilesTable.id, { onDelete: "cascade" }),
  status: judgingAssignmentStatusEnum("status").notNull().default("ASSIGNED"),
  matchScore: integer("match_score").notNull().default(0),
  matchReasons: text("match_reasons").array().notNull().default([]),
  conflictReason: text("conflict_reason"),
  assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  conflictDeclaredAt: timestamp("conflict_declared_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => ({
  eventIdUnique: unique("judging_assignments_event_id_id_unique").on(table.eventId, table.id),
  eventSubmissionJudgeUnique: uniqueIndex("judging_assignments_event_submission_judge_unique_idx").on(table.eventId, table.submissionId, table.judgeProfileId),
  eventSubmissionIndex: index("judging_assignments_event_submission_idx").on(table.eventId, table.submissionId),
  judgeIndex: index("judging_assignments_judge_profile_idx").on(table.judgeProfileId),
  eventPlanForeignKey: foreignKey({
    name: "judging_assignments_event_plan_fk",
    columns: [table.eventId, table.planId],
    foreignColumns: [judgingAssignmentPlansTable.eventId, judgingAssignmentPlansTable.id],
  }).onDelete("cascade"),
  eventSubmissionForeignKey: foreignKey({
    name: "judging_assignments_event_submission_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissionsTable.eventId, submissionsTable.id],
  }).onDelete("cascade"),
  eventJudgeForeignKey: foreignKey({
    name: "judging_assignments_event_judge_fk",
    columns: [table.eventId, table.judgeProfileId],
    foreignColumns: [judgeProfilesTable.eventId, judgeProfilesTable.id],
  }).onDelete("cascade"),
}));

export const judgingScoresTable = pgTable("judging_scores", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  assignmentId: text("assignment_id").notNull().references(() => judgingAssignmentsTable.id, { onDelete: "cascade" }),
  status: judgingScoreStatusEnum("status").notNull().default("DRAFT"),
  overallComments: text("overall_comments").notNull().default(""),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  reopenedAt: timestamp("reopened_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("judging_scores_event_id_id_unique").on(table.eventId, table.id),
  assignmentUnique: uniqueIndex("judging_scores_assignment_unique_idx").on(table.assignmentId),
  eventIndex: index("judging_scores_event_id_idx").on(table.eventId),
  eventAssignmentForeignKey: foreignKey({
    name: "judging_scores_event_assignment_fk",
    columns: [table.eventId, table.assignmentId],
    foreignColumns: [judgingAssignmentsTable.eventId, judgingAssignmentsTable.id],
  }).onDelete("cascade"),
}));

export const judgingScoreCriteriaTable = pgTable("judging_score_criteria", {
  id: text("id").primaryKey(),
  scoreId: text("score_id").notNull().references(() => judgingScoresTable.id, { onDelete: "cascade" }),
  criterionKey: text("criterion_key").notNull(),
  score: integer("score").notNull(),
  note: text("note").notNull().default(""),
}, (table) => ({
  scoreCriterionUnique: uniqueIndex("judging_score_criteria_unique_idx").on(table.scoreId, table.criterionKey),
}));

export const judgingReviewsTable = pgTable("judging_reviews", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  status: judgingReviewStatusEnum("status").notNull().default("ELIGIBLE"),
  submissionValid: boolean("submission_valid").notNull().default(false),
  repositoryAccessible: boolean("repository_accessible").notNull().default(false),
  eligibilityChecked: boolean("eligibility_checked").notNull().default(false),
  conflictsResolved: boolean("conflicts_resolved").notNull().default(false),
  scoringComplete: boolean("scoring_complete").notNull().default(false),
  manualReviewComplete: boolean("manual_review_complete").notNull().default(false),
  reviewerNotes: text("reviewer_notes").notNull().default(""),
  reviewedByUserId: text("reviewed_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  winnerConfirmedAt: timestamp("winner_confirmed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("judging_reviews_event_id_id_unique").on(table.eventId, table.id),
  submissionUnique: uniqueIndex("judging_reviews_submission_unique_idx").on(table.eventId, table.submissionId),
  eventSubmissionForeignKey: foreignKey({
    name: "judging_reviews_event_submission_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissionsTable.eventId, submissionsTable.id],
  }).onDelete("cascade"),
}));

export const judgingAwardsTable = pgTable("judging_awards", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull().references(() => tracksTable.id, { onDelete: "restrict" }),
  submissionId: text("submission_id").notNull().references(() => submissionsTable.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  status: judgingAwardStatusEnum("status").notNull().default("DRAFT"),
  createdByUserId: text("created_by_user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("judging_awards_event_id_id_unique").on(table.eventId, table.id),
  trackSubmissionUnique: uniqueIndex("judging_awards_track_submission_unique_idx").on(table.eventId, table.trackId, table.submissionId),
  confirmedTrackUnique: uniqueIndex("judging_awards_confirmed_track_unique_idx")
    .on(table.eventId, table.trackId)
    .where(sql`${table.status} = 'CONFIRMED'`),
  eventIndex: index("judging_awards_event_id_idx").on(table.eventId),
  eventTrackForeignKey: foreignKey({
    name: "judging_awards_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("restrict"),
  eventSubmissionForeignKey: foreignKey({
    name: "judging_awards_event_submission_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissionsTable.eventId, submissionsTable.id],
  }).onDelete("cascade"),
}));

export const insertJudgingConfigSchema = createInsertSchema(judgingConfigTable);
export const insertJudgeProfileSchema = createInsertSchema(judgeProfilesTable);
export const insertJudgingAssignmentPlanSchema = createInsertSchema(judgingAssignmentPlansTable);
export const insertJudgingAssignmentSchema = createInsertSchema(judgingAssignmentsTable);
export const insertJudgingScoreSchema = createInsertSchema(judgingScoresTable);
export const insertJudgingScoreCriteriaSchema = createInsertSchema(judgingScoreCriteriaTable);
export const insertJudgingReviewSchema = createInsertSchema(judgingReviewsTable);
export const insertJudgingAwardSchema = createInsertSchema(judgingAwardsTable);

export type JudgingConfig = typeof judgingConfigTable.$inferSelect;
export type JudgeProfile = typeof judgeProfilesTable.$inferSelect;
export type JudgingAssignmentPlan = typeof judgingAssignmentPlansTable.$inferSelect;
export type JudgingAssignment = typeof judgingAssignmentsTable.$inferSelect;
export type JudgingScore = typeof judgingScoresTable.$inferSelect;
export type JudgingScoreCriterion = typeof judgingScoreCriteriaTable.$inferSelect;
export type JudgingReview = typeof judgingReviewsTable.$inferSelect;
export type JudgingAward = typeof judgingAwardsTable.$inferSelect;
export type InsertJudgeProfile = z.infer<typeof insertJudgeProfileSchema>;