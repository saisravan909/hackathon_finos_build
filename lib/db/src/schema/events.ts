import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const eventStateEnum = pgEnum("event_state", [
  "DRAFT",
  "CFP",
  "REGISTRATION",
  "TEAM_FORMATION",
  "PRE_EVENT",
  "LIVE",
  "SUBMISSION",
  "JUDGING",
  "RESULTS",
  "CONTRIBUTION",
  "ARCHIVED",
]);

export const brandModeEnum = pgEnum("brand_mode", [
  "independent",
  "official",
]);

export type BrandPalette = Record<string, string>;

export type EventBranding = {
  organizationName: string;
  logoAssetUrl: string | null;
  faviconAssetUrl: string | null;
  typography: {
    sans: string;
    mono: string;
  };
  approvedColors: {
    light: BrandPalette;
    dark: BrandPalette;
  };
  footerIdentity: string;
  copyrightText: string;
  legalText: string;
  socialMetadata: {
    title: string;
    description: string;
    imageUrl: string | null;
  };
  contactInformation: string | null;
};

export const defaultEventBranding: EventBranding = {
  organizationName: "FINOS",
  logoAssetUrl: null,
  faviconAssetUrl: null,
  typography: {
    sans: "Plus Jakarta Sans",
    mono: "JetBrains Mono",
  },
  approvedColors: {
    light: {
      background: "42 29% 96%",
      foreground: "215 31% 17%",
      border: "40 17% 84%",
      input: "40 17% 84%",
      ring: "193 62% 36%",
      card: "42 31% 99%",
      cardForeground: "215 31% 17%",
      primary: "193 62% 36%",
      primaryForeground: "42 29% 96%",
      secondary: "40 17% 89%",
      secondaryForeground: "215 31% 17%",
      muted: "40 18% 91%",
      mutedForeground: "215 12% 45%",
      accent: "38 81% 53%",
      accentForeground: "215 31% 17%",
      destructive: "4 64% 45%",
      destructiveForeground: "42 29% 96%",
    },
    dark: {
      background: "215 31% 10%",
      foreground: "42 29% 96%",
      border: "215 24% 25%",
      input: "215 24% 25%",
      ring: "188 61% 53%",
      card: "215 28% 14%",
      cardForeground: "42 29% 96%",
      primary: "188 61% 53%",
      primaryForeground: "215 31% 10%",
      secondary: "215 24% 25%",
      secondaryForeground: "42 29% 96%",
      muted: "215 24% 20%",
      mutedForeground: "215 14% 68%",
      accent: "38 81% 53%",
      accentForeground: "215 31% 10%",
      destructive: "0 84% 60%",
      destructiveForeground: "0 0% 100%",
    },
  },
  footerIdentity: "FINOS · Open Finance Build Lab",
  copyrightText: "© {year} FINOS. Open Finance Build Lab.",
  legalText: "Official FINOS hackathon initiative. Final official event and contact details are TBD.",
  socialMetadata: {
    title: "Open Finance Build Lab — A FINOS Open Source Hackathon",
    description: "Build the open infrastructure finance can share.",
    imageUrl: null,
  },
  contactInformation: null,
};

export const eventsTable = pgTable("events", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull(),
  state: eventStateEnum("state").notNull().default("DRAFT"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  timezone: text("timezone").notNull().default("America/New_York"),
  location: text("location"),
  format: text("format"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const eventConfigsTable = pgTable("event_configs", {
  eventId: text("event_id")
    .primaryKey()
    .references(() => eventsTable.id, { onDelete: "cascade" }),
  brandMode: brandModeEnum("brand_mode").notNull().default("independent"),
  independenceNotice: text("independence_notice").notNull(),
  branding: jsonb("branding")
    .$type<EventBranding>()
    .notNull()
    .default(defaultEventBranding),
  registrationOpen: boolean("registration_open").notNull().default(false),
  cfpOpen: boolean("cfp_open").notNull().default(false),
  supportContact: text("support_contact"),
  socialLinks: jsonb("social_links")
    .$type<Array<{ label: string; url: string }>>()
    .notNull()
    .default([]),
  defaultTeamMaxMembers: integer("default_team_max_members").notNull().default(6),
  minimumTeamMembers: integer("minimum_team_members").notNull().default(2),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertEventSchema = createInsertSchema(eventsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export const insertEventConfigSchema = createInsertSchema(
  eventConfigsTable,
).omit({ updatedAt: true });

export type Event = typeof eventsTable.$inferSelect;
export type EventConfig = typeof eventConfigsTable.$inferSelect;
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type InsertEventConfig = z.infer<typeof insertEventConfigSchema>;