import {
  boolean,
  integer,
  pgEnum,
  foreignKey,
  pgTable,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { eventsTable } from "./events";
import { tracksTable } from "./tracks";

export const challengeStatusEnum = pgEnum("challenge_status", [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

export const challengesTable = pgTable("challenges", {
  id: text("id").primaryKey(),
  eventId: text("event_id")
    .notNull()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  trackId: text("track_id")
    .notNull()
    .references(() => tracksTable.id, { onDelete: "restrict" }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  shortProblem: text("short_problem").notNull(),
  difficulty: text("difficulty").notNull(),
  skills: text("skills").array().notNull().default([]),
  technologies: text("technologies").array().notNull().default([]),
  status: challengeStatusEnum("status").notNull().default("DRAFT"),
  teamCount: integer("team_count"),
  featured: boolean("featured").notNull().default(false),
  mission: text("mission").notNull(),
  financialServicesProblem: text("financial_services_problem").notNull(),
  technicalProblem: text("technical_problem").notNull(),
  whyItMatters: text("why_it_matters").notNull(),
  ecosystemAlignment: text("ecosystem_alignment").notNull(),
  existingWork: text("existing_work").notNull(),
  whatToBuild: text("what_to_build").notNull(),
  minimumOutcome: text("minimum_outcome").notNull(),
  stretchGoals: text("stretch_goals").array().notNull().default([]),
  starterRepositories: text("starter_repositories").array().notNull().default([]),
  requiredSkills: text("required_skills").array().notNull().default([]),
  expectedDeliverables: text("expected_deliverables").array().notNull().default([]),
  securityNotes: text("security_notes").notNull(),
  privacyNotes: text("privacy_notes").notNull(),
  evaluationCriteria: text("evaluation_criteria").array().notNull().default([]),
  mentorStatus: text("mentor_status").notNull(),
  maintainerStatus: text("maintainer_status").notNull(),
  submissionRequirements: text("submission_requirements")
    .array()
    .notNull()
    .default([]),
}, (table) => ({
  eventIdUnique: unique("challenges_event_id_id_unique").on(table.eventId, table.id),
  eventTrackForeignKey: foreignKey({
    name: "challenges_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("restrict"),
}));

export const insertChallengeSchema = createInsertSchema(challengesTable);
export type Challenge = typeof challengesTable.$inferSelect;
export type InsertChallenge = z.infer<typeof insertChallengeSchema>;