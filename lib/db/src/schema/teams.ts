import {
  boolean,
  integer,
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
import { challengesTable } from "./challenges";
import { eventsTable } from "./events";
import { tracksTable } from "./tracks";
import { usersTable } from "./users";

export const teamJoinStatusEnum = pgEnum("team_join_status", ["OPEN", "REQUEST_ONLY", "CLOSED"]);
export const teamMemberRoleEnum = pgEnum("team_member_role", ["CAPTAIN", "MEMBER"]);
export const teamJoinRequestStatusEnum = pgEnum("team_join_request_status", ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"]);

export const teamsTable = pgTable("teams", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull(),
  trackId: text("track_id").references(() => tracksTable.id, { onDelete: "set null" }),
  challengeId: text("challenge_id").references(() => challengesTable.id, { onDelete: "set null" }),
  maximumMembers: integer("maximum_members").notNull().default(6),
  participationMode: text("participation_mode").notNull(),
  timezone: text("timezone").notNull(),
  skillsAvailable: text("skills_available").array().notNull().default([]),
  skillsNeeded: text("skills_needed").array().notNull().default([]),
  joinStatus: teamJoinStatusEnum("join_status").notNull().default("OPEN"),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventIndex: index("teams_event_id_idx").on(table.eventId),
  trackIndex: index("teams_track_id_idx").on(table.trackId),
  challengeIndex: index("teams_challenge_id_idx").on(table.challengeId),
  eventIdUnique: unique("teams_event_id_id_unique").on(table.eventId, table.id),
  eventTrackForeignKey: foreignKey({
    name: "teams_event_track_fk",
    columns: [table.eventId, table.trackId],
    foreignColumns: [tracksTable.eventId, tracksTable.id],
  }).onDelete("set null"),
  eventChallengeForeignKey: foreignKey({
    name: "teams_event_challenge_fk",
    columns: [table.eventId, table.challengeId],
    foreignColumns: [challengesTable.eventId, challengesTable.id],
  }).onDelete("set null"),
}));

export const teamMembershipRoleEnum = teamMemberRoleEnum;

export const teamMembersTable = pgTable("team_members", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  role: teamMemberRoleEnum("role").notNull().default("MEMBER"),
  active: boolean("active").notNull().default(true),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  leftAt: timestamp("left_at", { withTimezone: true }),
}, (table) => ({
  eventTeamUnique: unique("team_members_event_id_id_unique").on(table.eventId, table.id),
  activeUserUnique: uniqueIndex("team_members_one_active_user_idx").on(table.eventId, table.userId).where(sql`${table.active} = true`),
  teamUserIndex: index("team_members_team_user_idx").on(table.teamId, table.userId),
  eventTeamForeignKey: foreignKey({
    name: "team_members_event_team_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teamsTable.eventId, teamsTable.id],
  }).onDelete("cascade"),
}));

export const teamJoinRequestsTable = pgTable("team_join_requests", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teamsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  message: text("message"),
  status: teamJoinRequestStatusEnum("status").notNull().default("PENDING"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => ({
  eventTeamUnique: unique("team_join_requests_event_id_id_unique").on(table.eventId, table.id),
  pendingUnique: uniqueIndex("team_join_requests_one_pending_idx").on(table.eventId, table.teamId, table.userId).where(sql`${table.status} = 'PENDING'`),
  teamStatusIndex: index("team_join_requests_team_status_idx").on(table.teamId, table.status),
  eventTeamForeignKey: foreignKey({
    name: "team_join_requests_event_team_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teamsTable.eventId, teamsTable.id],
  }).onDelete("cascade"),
}));

export const insertTeamSchema = createInsertSchema(teamsTable);
export const insertTeamMemberSchema = createInsertSchema(teamMembersTable);
export const insertTeamJoinRequestSchema = createInsertSchema(teamJoinRequestsTable);
export type Team = typeof teamsTable.$inferSelect;
export type TeamMember = typeof teamMembersTable.$inferSelect;
export type TeamJoinRequest = typeof teamJoinRequestsTable.$inferSelect;
export type InsertTeam = z.infer<typeof insertTeamSchema>;