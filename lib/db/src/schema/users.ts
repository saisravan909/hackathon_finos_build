import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: text("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  email: text("email").notNull(),
  githubUsername: text("github_username"),
  organization: text("organization"),
  roleDescription: text("role_description"),
  technicalSkills: text("technical_skills").array().notNull().default([]),
  domainSkills: text("domain_skills").array().notNull().default([]),
  finosFamiliarity: text("finos_familiarity"),
  preferredTracks: text("preferred_tracks").array().notNull().default([]),
  participationMode: text("participation_mode"),
  timezone: text("timezone").notNull().default("America/New_York"),
  teamStatus: text("team_status"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable);
export type User = typeof usersTable.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;