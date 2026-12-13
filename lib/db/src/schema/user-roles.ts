import { pgEnum, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const appRoleEnum = pgEnum("app_role", [
  "PARTICIPANT",
  "TEAM_CAPTAIN",
  "MENTOR",
  "JUDGE",
  "CHALLENGE_OWNER",
  "ORGANIZER",
  "ADMIN",
]);

export const userRolesTable = pgTable(
  "user_roles",
  {
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    role: appRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.role] })],
);

export const insertUserRoleSchema = createInsertSchema(userRolesTable);
export type UserRole = typeof userRolesTable.$inferSelect;
export type InsertUserRole = z.infer<typeof insertUserRoleSchema>;