CREATE TYPE "public"."brand_mode" AS ENUM('independent', 'official');--> statement-breakpoint
CREATE TYPE "public"."event_state" AS ENUM('DRAFT', 'CFP', 'REGISTRATION', 'TEAM_FORMATION', 'PRE_EVENT', 'LIVE', 'SUBMISSION', 'JUDGING', 'RESULTS', 'CONTRIBUTION', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."challenge_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."schedule_status" AS ENUM('SCHEDULED', 'DELAYED', 'MOVED', 'CANCELLED', 'COMPLETE');--> statement-breakpoint
CREATE TYPE "public"."app_role" AS ENUM('PARTICIPANT', 'TEAM_CAPTAIN', 'MENTOR', 'JUDGE', 'CHALLENGE_OWNER', 'ORGANIZER', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'WAITLISTED', 'REJECTED', 'CANCELLED', 'CHECKED_IN');--> statement-breakpoint
CREATE TYPE "public"."challenge_proposal_status" AS ENUM('DRAFT', 'SUBMITTED', 'NEEDS_CHANGES', 'APPROVED', 'REJECTED', 'PUBLISHED');--> statement-breakpoint
CREATE TYPE "public"."team_join_request_status" AS ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."team_join_status" AS ENUM('OPEN', 'REQUEST_ONLY', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."team_member_role" AS ENUM('CAPTAIN', 'MEMBER');--> statement-breakpoint
CREATE TYPE "public"."mentor_contact_visibility" AS ENUM('PUBLIC', 'PRIVATE');--> statement-breakpoint
CREATE TYPE "public"."mentor_request_status" AS ENUM('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."mentor_request_urgency" AS ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('DRAFT', 'READY', 'SUBMITTED', 'VALIDATING', 'VALID', 'INVALID', 'LATE', 'WITHDRAWN', 'LOCKED');--> statement-breakpoint
CREATE TYPE "public"."validation_check_status" AS ENUM('PASS', 'FAIL', 'WARN', 'SKIPPED');--> statement-breakpoint
CREATE TYPE "public"."judging_assignment_status" AS ENUM('ASSIGNED', 'CONFLICT', 'COMPLETED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."judging_award_status" AS ENUM('DRAFT', 'CONFIRMED');--> statement-breakpoint
CREATE TYPE "public"."judging_plan_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."judging_review_status" AS ENUM('ELIGIBLE', 'UNDER_REVIEW', 'FINALIST', 'WINNER', 'NOT_SELECTED');--> statement-breakpoint
CREATE TYPE "public"."judging_score_status" AS ENUM('DRAFT', 'SUBMITTED', 'REOPENED');--> statement-breakpoint
CREATE TYPE "public"."announcement_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."announcement_type" AS ENUM('GENERAL', 'IMPORTANT', 'URGENT');--> statement-breakpoint
CREATE TYPE "public"."contribution_checkpoint_period" AS ENUM('30_DAY', '60_DAY', '90_DAY');--> statement-breakpoint
CREATE TYPE "public"."contribution_disposition" AS ENUM('PR_EXISTING_PROJECT', 'ISSUE_EXISTING_PROJECT', 'SPEC_CONTRIBUTION', 'TECHNICAL_INCUBATION', 'REFERENCE_IMPLEMENTATION', 'DOCUMENTATION', 'RESEARCH', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."contribution_status" AS ENUM('NOT_STARTED', 'PLANNED', 'IN_PROGRESS', 'PR_OPEN', 'UNDER_REVIEW', 'MERGED', 'COMPLETED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."email_delivery_status" AS ENUM('PENDING', 'SENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TABLE "event_configs" (
	"event_id" text PRIMARY KEY NOT NULL,
	"brand_mode" "brand_mode" DEFAULT 'independent' NOT NULL,
	"independence_notice" text NOT NULL,
	"registration_open" boolean DEFAULT false NOT NULL,
	"cfp_open" boolean DEFAULT false NOT NULL,
	"support_contact" text,
	"social_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_team_max_members" integer DEFAULT 6 NOT NULL,
	"minimum_team_members" integer DEFAULT 2 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"tagline" text NOT NULL,
	"state" "event_state" DEFAULT 'DRAFT' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"location" text,
	"format" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "tracks_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"track_id" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"short_problem" text NOT NULL,
	"difficulty" text NOT NULL,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"technologies" text[] DEFAULT '{}' NOT NULL,
	"status" "challenge_status" DEFAULT 'DRAFT' NOT NULL,
	"team_count" integer,
	"featured" boolean DEFAULT false NOT NULL,
	"mission" text NOT NULL,
	"financial_services_problem" text NOT NULL,
	"technical_problem" text NOT NULL,
	"why_it_matters" text NOT NULL,
	"ecosystem_alignment" text NOT NULL,
	"existing_work" text NOT NULL,
	"what_to_build" text NOT NULL,
	"minimum_outcome" text NOT NULL,
	"stretch_goals" text[] DEFAULT '{}' NOT NULL,
	"starter_repositories" text[] DEFAULT '{}' NOT NULL,
	"required_skills" text[] DEFAULT '{}' NOT NULL,
	"expected_deliverables" text[] DEFAULT '{}' NOT NULL,
	"security_notes" text NOT NULL,
	"privacy_notes" text NOT NULL,
	"evaluation_criteria" text[] DEFAULT '{}' NOT NULL,
	"mentor_status" text NOT NULL,
	"maintainer_status" text NOT NULL,
	"submission_requirements" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "challenges_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"url" text NOT NULL,
	"category" text NOT NULL,
	"track_id" text,
	"challenge_id" text,
	"type" text NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_items" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"timezone" text NOT NULL,
	"location" text,
	"room" text,
	"type" text NOT NULL,
	"track_id" text,
	"speaker" text,
	"livestream_url" text,
	"status" "schedule_status" DEFAULT 'SCHEDULED' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"clerk_user_id" text NOT NULL,
	"display_name" text NOT NULL,
	"email" text NOT NULL,
	"github_username" text,
	"organization" text,
	"role_description" text,
	"technical_skills" text[] DEFAULT '{}' NOT NULL,
	"domain_skills" text[] DEFAULT '{}' NOT NULL,
	"finos_familiarity" text,
	"preferred_tracks" text[] DEFAULT '{}' NOT NULL,
	"participation_mode" text,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"team_status" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" text NOT NULL,
	"role" "app_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "registrations" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" "registration_status" DEFAULT 'DRAFT' NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"organization" text,
	"role" text,
	"github_username" text,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"areas_of_interest" text[] DEFAULT '{}' NOT NULL,
	"preferred_tracks" text[] DEFAULT '{}' NOT NULL,
	"team_status" text,
	"attendance_mode" text,
	"accessibility_notes" text,
	"policy_version" text DEFAULT '2026-08-28' NOT NULL,
	"policy_acknowledgements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"policies_accepted_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"changes" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenge_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"track_id" text,
	"title" text NOT NULL,
	"short_description" text NOT NULL,
	"business_problem" text NOT NULL,
	"financial_services_relevance" text NOT NULL,
	"technical_problem" text NOT NULL,
	"finos_technologies" text[] DEFAULT '{}' NOT NULL,
	"desired_outcome" text NOT NULL,
	"expected_open_source_artifact" text NOT NULL,
	"recommended_technologies" text[] DEFAULT '{}' NOT NULL,
	"public_synthetic_datasets" text NOT NULL,
	"starter_repositories" text[] DEFAULT '{}' NOT NULL,
	"relevant_issues" text NOT NULL,
	"maintainer_contact" text NOT NULL,
	"mentor_availability" text NOT NULL,
	"skills_required" text[] DEFAULT '{}' NOT NULL,
	"difficulty" text NOT NULL,
	"security_considerations" text NOT NULL,
	"privacy_considerations" text NOT NULL,
	"dependencies" text NOT NULL,
	"success_criteria" text[] DEFAULT '{}' NOT NULL,
	"stretch_goals" text[] DEFAULT '{}' NOT NULL,
	"continuation_pathway" text NOT NULL,
	"status" "challenge_proposal_status" DEFAULT 'DRAFT' NOT NULL,
	"readiness_scores" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"readiness_score" integer,
	"reviewer_notes" text,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"published_challenge_id" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_join_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"message" text,
	"status" "team_join_request_status" DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "team_member_role" DEFAULT 'MEMBER' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text NOT NULL,
	"track_id" text,
	"challenge_id" text,
	"maximum_members" integer DEFAULT 6 NOT NULL,
	"participation_mode" text NOT NULL,
	"timezone" text NOT NULL,
	"skills_available" text[] DEFAULT '{}' NOT NULL,
	"skills_needed" text[] DEFAULT '{}' NOT NULL,
	"join_status" "team_join_status" DEFAULT 'OPEN' NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "mentor_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"organization" text NOT NULL,
	"bio" text NOT NULL,
	"expertise" text[] DEFAULT '{}' NOT NULL,
	"finos_technologies" text[] DEFAULT '{}' NOT NULL,
	"available_times" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"participation_mode" text NOT NULL,
	"profile_image_url" text,
	"contact_visibility" "mentor_contact_visibility" DEFAULT 'PRIVATE' NOT NULL,
	"can_view_open_queue" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mentor_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"requester_user_id" text NOT NULL,
	"team_id" text NOT NULL,
	"challenge_id" text,
	"assigned_mentor_id" text,
	"category" text NOT NULL,
	"short_summary" text NOT NULL,
	"detailed_question" text NOT NULL,
	"repository_url" text,
	"relevant_issue_error" text,
	"urgency" "mentor_request_urgency" DEFAULT 'NORMAL' NOT NULL,
	"status" "mentor_request_status" DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_at" timestamp with time zone,
	"first_response_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_checklist_completions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"item_id" text NOT NULL,
	"user_id" text NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_checklist_items" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"description" text NOT NULL,
	"href" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submission_deadline_config" (
	"event_id" text PRIMARY KEY NOT NULL,
	"deadline_at" timestamp with time zone,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"lock_at_deadline" boolean DEFAULT true NOT NULL,
	"mark_incomplete_late" boolean DEFAULT true NOT NULL,
	"allow_late_submissions" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submission_extensions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"new_deadline_at" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"granted_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submission_validation_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"submission_id" text NOT NULL,
	"check_key" text NOT NULL,
	"status" "validation_check_status" NOT NULL,
	"message" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_id" text NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"status" "submission_status" DEFAULT 'DRAFT' NOT NULL,
	"project_title" text DEFAULT '' NOT NULL,
	"track_id" text,
	"challenge_id" text,
	"problem_statement" text DEFAULT '' NOT NULL,
	"solution_summary" text DEFAULT '' NOT NULL,
	"technical_architecture" text DEFAULT '' NOT NULL,
	"repository_url" text DEFAULT '' NOT NULL,
	"demo_url" text,
	"documentation_url" text,
	"technologies" text[] DEFAULT '{}' NOT NULL,
	"ai_usage" text DEFAULT '' NOT NULL,
	"pre_existing_components" text DEFAULT '' NOT NULL,
	"hackathon_work" text DEFAULT '' NOT NULL,
	"security_privacy_considerations" text DEFAULT '' NOT NULL,
	"limitations" text DEFAULT '' NOT NULL,
	"contribution_target" text DEFAULT '' NOT NULL,
	"finos_issue_pr_url" text,
	"thirty_day_milestone" text DEFAULT '' NOT NULL,
	"architecture_diagram_url" text,
	"screenshot_urls" text[] DEFAULT '{}' NOT NULL,
	"validation_summary" text,
	"unlocked_until" timestamp with time zone,
	"unlocked_by_user_id" text,
	"unlock_reason" text,
	"submitted_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"locked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judge_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"organization" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"expertise" text[] DEFAULT '{}' NOT NULL,
	"tracks" text[] DEFAULT '{}' NOT NULL,
	"conflict_organizations" text[] DEFAULT '{}' NOT NULL,
	"conflict_teams_projects" text[] DEFAULT '{}' NOT NULL,
	"availability" text DEFAULT '' NOT NULL,
	"conflict_declared" boolean DEFAULT false NOT NULL,
	"conflict_declared_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_assignment_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"status" "judging_plan_status" DEFAULT 'DRAFT' NOT NULL,
	"generated_by_user_id" text NOT NULL,
	"reviewed_by_user_id" text,
	"target_judges_per_submission" integer DEFAULT 3 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"judge_profile_id" text NOT NULL,
	"status" "judging_assignment_status" DEFAULT 'ASSIGNED' NOT NULL,
	"match_score" integer DEFAULT 0 NOT NULL,
	"match_reasons" text[] DEFAULT '{}' NOT NULL,
	"conflict_reason" text,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"conflict_declared_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "judging_awards" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"track_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"label" text NOT NULL,
	"status" "judging_award_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_config" (
	"event_id" text PRIMARY KEY NOT NULL,
	"judges_per_submission" integer DEFAULT 3 NOT NULL,
	"outlier_threshold" real DEFAULT 20 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"status" "judging_review_status" DEFAULT 'ELIGIBLE' NOT NULL,
	"submission_valid" boolean DEFAULT false NOT NULL,
	"repository_accessible" boolean DEFAULT false NOT NULL,
	"eligibility_checked" boolean DEFAULT false NOT NULL,
	"conflicts_resolved" boolean DEFAULT false NOT NULL,
	"scoring_complete" boolean DEFAULT false NOT NULL,
	"manual_review_complete" boolean DEFAULT false NOT NULL,
	"reviewer_notes" text DEFAULT '' NOT NULL,
	"reviewed_by_user_id" text,
	"winner_confirmed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_score_criteria" (
	"id" text PRIMARY KEY NOT NULL,
	"score_id" text NOT NULL,
	"criterion_key" text NOT NULL,
	"score" integer NOT NULL,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judging_scores" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"assignment_id" text NOT NULL,
	"status" "judging_score_status" DEFAULT 'DRAFT' NOT NULL,
	"overall_comments" text DEFAULT '' NOT NULL,
	"submitted_at" timestamp with time zone,
	"locked_at" timestamp with time zone,
	"reopened_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"type" "announcement_type" DEFAULT 'GENERAL' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"publish_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"status" "announcement_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"submission_id" text NOT NULL,
	"disposition" "contribution_disposition" NOT NULL,
	"status" "contribution_status" DEFAULT 'NOT_STARTED' NOT NULL,
	"checkpoint_period" "contribution_checkpoint_period" NOT NULL,
	"owner" text DEFAULT '' NOT NULL,
	"target_project" text DEFAULT '' NOT NULL,
	"github_issue_url" text,
	"github_pr_url" text,
	"milestone" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"checkpoint_date" date,
	"updated_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"template_key" text NOT NULL,
	"recipient" text NOT NULL,
	"subject" text NOT NULL,
	"text_body" text NOT NULL,
	"html_body" text NOT NULL,
	"status" "email_delivery_status" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"provider_message_id" text,
	"last_error" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_configs" ADD CONSTRAINT "event_configs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_proposals" ADD CONSTRAINT "challenge_proposals_published_challenge_id_challenges_id_fk" FOREIGN KEY ("published_challenge_id") REFERENCES "public"."challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_join_requests" ADD CONSTRAINT "team_join_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD CONSTRAINT "mentor_profiles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD CONSTRAINT "mentor_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_requester_user_id_users_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_requests" ADD CONSTRAINT "mentor_requests_assigned_mentor_id_mentor_profiles_id_fk" FOREIGN KEY ("assigned_mentor_id") REFERENCES "public"."mentor_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_checklist_completions" ADD CONSTRAINT "onboarding_checklist_completions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_checklist_completions" ADD CONSTRAINT "onboarding_checklist_completions_item_id_onboarding_checklist_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."onboarding_checklist_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_checklist_completions" ADD CONSTRAINT "onboarding_checklist_completions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_checklist_items" ADD CONSTRAINT "onboarding_checklist_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_deadline_config" ADD CONSTRAINT "submission_deadline_config_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_extensions" ADD CONSTRAINT "submission_extensions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_extensions" ADD CONSTRAINT "submission_extensions_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_extensions" ADD CONSTRAINT "submission_extensions_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_validation_checks" ADD CONSTRAINT "submission_validation_checks_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_unlocked_by_user_id_users_id_fk" FOREIGN KEY ("unlocked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judge_profiles" ADD CONSTRAINT "judge_profiles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judge_profiles" ADD CONSTRAINT "judge_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignment_plans" ADD CONSTRAINT "judging_assignment_plans_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignment_plans" ADD CONSTRAINT "judging_assignment_plans_generated_by_user_id_users_id_fk" FOREIGN KEY ("generated_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignment_plans" ADD CONSTRAINT "judging_assignment_plans_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_plan_id_judging_assignment_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."judging_assignment_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_assignments" ADD CONSTRAINT "judging_assignments_judge_profile_id_judge_profiles_id_fk" FOREIGN KEY ("judge_profile_id") REFERENCES "public"."judge_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_awards" ADD CONSTRAINT "judging_awards_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_config" ADD CONSTRAINT "judging_config_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_reviews" ADD CONSTRAINT "judging_reviews_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_reviews" ADD CONSTRAINT "judging_reviews_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_reviews" ADD CONSTRAINT "judging_reviews_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_score_criteria" ADD CONSTRAINT "judging_score_criteria_score_id_judging_scores_id_fk" FOREIGN KEY ("score_id") REFERENCES "public"."judging_scores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_scores" ADD CONSTRAINT "judging_scores_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judging_scores" ADD CONSTRAINT "judging_scores_assignment_id_judging_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."judging_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "team_join_requests_one_pending_idx" ON "team_join_requests" USING btree ("team_id","user_id") WHERE "team_join_requests"."status" = 'PENDING';--> statement-breakpoint
CREATE INDEX "team_join_requests_team_status_idx" ON "team_join_requests" USING btree ("team_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_one_active_user_idx" ON "team_members" USING btree ("user_id") WHERE "team_members"."active" = true;--> statement-breakpoint
CREATE INDEX "team_members_team_user_idx" ON "team_members" USING btree ("team_id","user_id");--> statement-breakpoint
CREATE INDEX "teams_event_id_idx" ON "teams" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "teams_track_id_idx" ON "teams" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "teams_challenge_id_idx" ON "teams" USING btree ("challenge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mentor_profiles_event_user_idx" ON "mentor_profiles" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "mentor_profiles_event_idx" ON "mentor_profiles" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "mentor_requests_event_status_idx" ON "mentor_requests" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "mentor_requests_mentor_status_idx" ON "mentor_requests" USING btree ("assigned_mentor_id","status");--> statement-breakpoint
CREATE INDEX "mentor_requests_requester_idx" ON "mentor_requests" USING btree ("requester_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_completions_participant_item_idx" ON "onboarding_checklist_completions" USING btree ("item_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_items_event_key_idx" ON "onboarding_checklist_items" USING btree ("event_id","key");--> statement-breakpoint
CREATE INDEX "submission_extensions_submission_id_idx" ON "submission_extensions" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submission_validation_checks_unique_idx" ON "submission_validation_checks" USING btree ("submission_id","check_key");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_one_primary_team_idx" ON "submissions" USING btree ("team_id") WHERE "submissions"."is_primary" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_repository_url_unique_idx" ON "submissions" USING btree (lower("repository_url")) WHERE "submissions"."repository_url" <> '';--> statement-breakpoint
CREATE INDEX "submissions_event_id_idx" ON "submissions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "submissions_status_idx" ON "submissions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "judge_profiles_event_user_unique_idx" ON "judge_profiles" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "judge_profiles_event_id_idx" ON "judge_profiles" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "judging_assignment_plans_event_id_idx" ON "judging_assignment_plans" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_assignments_plan_submission_judge_unique_idx" ON "judging_assignments" USING btree ("plan_id","submission_id","judge_profile_id");--> statement-breakpoint
CREATE INDEX "judging_assignments_event_submission_idx" ON "judging_assignments" USING btree ("event_id","submission_id");--> statement-breakpoint
CREATE INDEX "judging_assignments_judge_profile_idx" ON "judging_assignments" USING btree ("judge_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_awards_track_submission_unique_idx" ON "judging_awards" USING btree ("track_id","submission_id");--> statement-breakpoint
CREATE INDEX "judging_awards_event_id_idx" ON "judging_awards" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_reviews_submission_unique_idx" ON "judging_reviews" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_score_criteria_unique_idx" ON "judging_score_criteria" USING btree ("score_id","criterion_key");--> statement-breakpoint
CREATE UNIQUE INDEX "judging_scores_assignment_unique_idx" ON "judging_scores" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "judging_scores_event_id_idx" ON "judging_scores" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "announcements_event_publish_idx" ON "announcements" USING btree ("event_id","publish_at");--> statement-breakpoint
CREATE INDEX "announcements_status_idx" ON "announcements" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "contributions_submission_checkpoint_unique_idx" ON "contributions" USING btree ("submission_id","checkpoint_period");--> statement-breakpoint
CREATE INDEX "contributions_event_id_idx" ON "contributions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "contributions_status_idx" ON "contributions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "email_deliveries_dedupe_key_idx" ON "email_deliveries" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "email_deliveries_event_status_idx" ON "email_deliveries" USING btree ("event_id","status");