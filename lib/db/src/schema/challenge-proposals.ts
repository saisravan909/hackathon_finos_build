import {
  integer,
  jsonb,
  pgEnum,
  foreignKey,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { tracksTable } from "./tracks";
import { usersTable } from "./users";
import { challengesTable } from "./challenges";

export const challengeProposalStatusEnum = pgEnum("challenge_proposal_status", [
  "DRAFT",
  "SUBMITTED",
  "NEEDS_CHANGES",
  "APPROVED",
  "REJECTED",
  "PUBLISHED",
]);

export const challengeProposalsTable = pgTable("challenge_proposals", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  ownerUserId: text("owner_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  trackId: text("track_id").references(() => tracksTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  shortDescription: text("short_description").notNull(),
  businessProblem: text("business_problem").notNull(),
  financialServicesRelevance: text("financial_services_relevance").notNull(),
  technicalProblem: text("technical_problem").notNull(),
  finosTechnologies: text("finos_technologies").array().notNull().default([]),
  desiredOutcome: text("desired_outcome").notNull(),
  expectedOpenSourceArtifact: text("expected_open_source_artifact").notNull(),
  recommendedTechnologies: text("recommended_technologies").array().notNull().default([]),
  publicSyntheticDatasets: text("public_synthetic_datasets").notNull(),
  starterRepositories: text("starter_repositories").array().notNull().default([]),
  relevantIssues: text("relevant_issues").notNull(),
  maintainerContact: text("maintainer_contact").notNull(),
  mentorAvailability: text("mentor_availability").notNull(),
  skillsRequired: text("skills_required").array().notNull().default([]),
  difficulty: text("difficulty").notNull(),
  securityConsiderations: text("security_considerations").notNull(),
  privacyConsiderations: text("privacy_considerations").notNull(),
  dependencies: text("dependencies").notNull(),
  successCriteria: text("success_criteria").array().notNull().default([]),
  stretchGoals: text("stretch_goals").array().notNull().default([]),
  continuationPathway: text("continuation_pathway").notNull(),
  status: challengeProposalStatusEnum("status").notNull().default("DRAFT"),
  readinessScores: jsonb("readiness_scores").$type<Record<string, number>>().notNull().default({}),
  readinessScore: integer("readiness_score"),
  reviewerNotes: text("reviewer_notes"),
  reviewedByUserId: text("reviewed_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  publishedChallengeId: text("published_challenge_id").references(() => challengesTable.id, { onDelete: "set null" }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIdUnique: unique("challenge_proposals_event_id_id_unique").on(table.eventId, table.id),
  eventTrackForeignKey: foreignKey({
    name: "challenge_proposals_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("set null"),
  eventPublishedChallengeForeignKey: foreignKey({
    name: "challenge_proposals_event_published_challenge_fk",
    columns: [table.eventId, table.publishedChallengeId],
    foreignColumns: [challengesTable.eventId, challengesTable.id],
  }).onDelete("set null"),
}));

export const insertChallengeProposalSchema = createInsertSchema(challengeProposalsTable);
export type ChallengeProposal = typeof challengeProposalsTable.$inferSelect;
export type InsertChallengeProposal = z.infer<typeof insertChallengeProposalSchema>;