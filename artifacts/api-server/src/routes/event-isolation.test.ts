import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("event isolation keeps event-scoped records and relationships separated", async (t) => {
  if (process.env.RUN_EVENT_ISOLATION_TESTS !== "1") {
    t.skip("set RUN_EVENT_ISOLATION_TESTS=1 with EVENT_ISOLATION_DATABASE_URL to run");
    return;
  }

  const databaseUrl = process.env.EVENT_ISOLATION_DATABASE_URL;
  assert.ok(
    databaseUrl,
    "EVENT_ISOLATION_DATABASE_URL must point to a disposable migrated database when RUN_EVENT_ISOLATION_TESTS=1",
  );
  process.env.DATABASE_URL = databaseUrl;

  // The API package intentionally does not depend on pg at runtime; this opt-in
  // test reuses the database package's already-installed driver.
  // @ts-expect-error The workspace-local CommonJS driver has no declaration at this test-only path.
  const { default: pg } = await import("../../../../lib/db/node_modules/pg/lib/index.js");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { sql } = await import("drizzle-orm");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  const db = drizzle(client);
  const suffix = randomUUID();
  const rollback = new Error("rollback isolation fixtures");
  const ids = {
    eventA: `isolation-a-${suffix}`,
    eventB: `isolation-b-${suffix}`,
    userA: `isolation-user-a-${suffix}`,
    userB: `isolation-user-b-${suffix}`,
    trackA: `isolation-track-a-${suffix}`,
    trackB: `isolation-track-b-${suffix}`,
    teamA: `isolation-team-a-${suffix}`,
    teamB: `isolation-team-b-${suffix}`,
    requestA: `isolation-request-a-${suffix}`,
    requestB: `isolation-request-b-${suffix}`,
    resourceA: `isolation-resource-a-${suffix}`,
    resourceB: `isolation-resource-b-${suffix}`,
    scheduleA: `isolation-schedule-a-${suffix}`,
    scheduleB: `isolation-schedule-b-${suffix}`,
    mentorA: `isolation-mentor-a-${suffix}`,
    mentorB: `isolation-mentor-b-${suffix}`,
    mentorRequestA: `isolation-mentor-request-a-${suffix}`,
    mentorRequestB: `isolation-mentor-request-b-${suffix}`,
    onboardingA: `isolation-onboarding-a-${suffix}`,
    onboardingB: `isolation-onboarding-b-${suffix}`,
    completionA: `isolation-completion-a-${suffix}`,
    completionB: `isolation-completion-b-${suffix}`,
    submissionA: `isolation-submission-a-${suffix}`,
    submissionB: `isolation-submission-b-${suffix}`,
    judgeA: `isolation-judge-a-${suffix}`,
    judgeB: `isolation-judge-b-${suffix}`,
    planA: `isolation-plan-a-${suffix}`,
    planB: `isolation-plan-b-${suffix}`,
    assignmentA: `isolation-assignment-a-${suffix}`,
    assignmentB: `isolation-assignment-b-${suffix}`,
    scoreA: `isolation-score-a-${suffix}`,
    scoreB: `isolation-score-b-${suffix}`,
    reviewA: `isolation-review-a-${suffix}`,
    reviewB: `isolation-review-b-${suffix}`,
    awardA: `isolation-award-a-${suffix}`,
    awardB: `isolation-award-b-${suffix}`,
    announcementA: `isolation-announcement-a-${suffix}`,
    announcementB: `isolation-announcement-b-${suffix}`,
    registrationA: `isolation-registration-a-${suffix}`,
    registrationB: `isolation-registration-b-${suffix}`,
    contributionA: `isolation-contribution-a-${suffix}`,
    contributionB: `isolation-contribution-b-${suffix}`,
    notificationA: `isolation-notification-a-${suffix}`,
    notificationB: `isolation-notification-b-${suffix}`,
    auditA: `isolation-audit-a-${suffix}`,
    auditB: `isolation-audit-b-${suffix}`,
  };

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`
        insert into events (id, slug, name, tagline, state)
        values
          (${ids.eventA}, ${ids.eventA}, 'Isolation A', 'A', 'REGISTRATION'),
          (${ids.eventB}, ${ids.eventB}, 'Isolation B', 'B', 'REGISTRATION')
      `);
      await tx.execute(sql`
        insert into event_configs (event_id, independence_notice)
        values
          (${ids.eventA}, 'A'),
          (${ids.eventB}, 'B')
      `);
      await tx.execute(sql`
        insert into users (id, clerk_user_id, display_name, email)
        values
          (${ids.userA}, ${ids.userA}, 'Isolation User A', ${`${ids.userA}@example.test`}),
          (${ids.userB}, ${ids.userB}, 'Isolation User B', ${`${ids.userB}@example.test`})
      `);
      await tx.execute(sql`
        insert into tracks (id, event_id, slug, name, description)
        values
          (${ids.trackA}, ${ids.eventA}, ${ids.trackA}, 'Track A', 'A'),
          (${ids.trackB}, ${ids.eventB}, ${ids.trackB}, 'Track B', 'B')
      `);
      await tx.execute(sql`
        insert into teams (id, event_id, name, slug, description, participation_mode, timezone)
        values
          (${ids.teamA}, ${ids.eventA}, 'Team A', ${ids.teamA}, 'A', 'REMOTE', 'America/New_York'),
          (${ids.teamB}, ${ids.eventB}, 'Team B', ${ids.teamB}, 'B', 'REMOTE', 'America/New_York')
      `);
      await tx.execute(sql`
        insert into team_members (id, event_id, team_id, user_id, role)
        values
          (${`member-a-${suffix}`}, ${ids.eventA}, ${ids.teamA}, ${ids.userA}, 'CAPTAIN'),
          (${`member-b-${suffix}`}, ${ids.eventB}, ${ids.teamB}, ${ids.userB}, 'CAPTAIN')
      `);
      await tx.execute(sql`
        insert into team_join_requests (id, event_id, team_id, user_id, message)
        values
          (${ids.requestA}, ${ids.eventA}, ${ids.teamA}, ${ids.userB}, 'A'),
          (${ids.requestB}, ${ids.eventB}, ${ids.teamB}, ${ids.userA}, 'B')
      `);
      await tx.execute(sql`
        insert into resources (id, event_id, title, description, url, category, type)
        values
          (${ids.resourceA}, ${ids.eventA}, 'Resource A', 'A', 'https://example.test/a', 'GUIDE', 'LINK'),
          (${ids.resourceB}, ${ids.eventB}, 'Resource B', 'B', 'https://example.test/b', 'GUIDE', 'LINK')
      `);
      await tx.execute(sql`
        insert into schedule_items (id, event_id, title, description, starts_at, ends_at, timezone, type)
       values
         (${ids.scheduleA}, ${ids.eventA}, 'Schedule A', 'A', now(), now() + interval '1 hour', 'America/New_York', 'GENERAL'),
         (${ids.scheduleB}, ${ids.eventB}, 'Schedule B', 'B', now(), now() + interval '1 hour', 'America/New_York', 'GENERAL')
      `);
      await tx.execute(sql`
        insert into announcements (id, event_id, type, title, body, publish_at, status, created_by_user_id)
        values
          (${ids.announcementA}, ${ids.eventA}, 'GENERAL', 'Announcement A', 'A', now(), 'DRAFT', ${ids.userA}),
          (${ids.announcementB}, ${ids.eventB}, 'GENERAL', 'Announcement B', 'B', now(), 'DRAFT', ${ids.userB})
      `);
      await tx.execute(sql`
        insert into mentor_profiles (id, event_id, user_id, name, title, organization, bio, participation_mode)
        values
          (${ids.mentorA}, ${ids.eventA}, ${ids.userA}, 'Mentor A', 'A', 'Org A', 'A', 'REMOTE'),
          (${ids.mentorB}, ${ids.eventB}, ${ids.userB}, 'Mentor B', 'B', 'Org B', 'B', 'REMOTE')
      `);
      await tx.execute(sql`
        insert into mentor_requests (id, event_id, requester_user_id, team_id, category, short_summary, detailed_question)
        values
          (${ids.mentorRequestA}, ${ids.eventA}, ${ids.userA}, ${ids.teamA}, 'TECHNICAL', 'A', 'A'),
          (${ids.mentorRequestB}, ${ids.eventB}, ${ids.userB}, ${ids.teamB}, 'TECHNICAL', 'B', 'B')
      `);
      await tx.execute(sql`
        insert into onboarding_checklist_items (id, event_id, key, label, description)
        values
          (${ids.onboardingA}, ${ids.eventA}, ${ids.onboardingA}, 'A', 'A'),
          (${ids.onboardingB}, ${ids.eventB}, ${ids.onboardingB}, 'B', 'B')
      `);
      await tx.execute(sql`
        insert into onboarding_checklist_completions (id, event_id, item_id, user_id)
        values
          (${ids.completionA}, ${ids.eventA}, ${ids.onboardingA}, ${ids.userA}),
          (${ids.completionB}, ${ids.eventB}, ${ids.onboardingB}, ${ids.userB})
      `);
      await tx.execute(sql`
        insert into submissions (id, event_id, team_id, project_title, track_id, status)
        values
          (${ids.submissionA}, ${ids.eventA}, ${ids.teamA}, 'Submission A', ${ids.trackA}, 'VALID'),
          (${ids.submissionB}, ${ids.eventB}, ${ids.teamB}, 'Submission B', ${ids.trackB}, 'VALID')
      `);
      await tx.execute(sql`
        insert into registrations (id, event_id, user_id, status, name, email, policy_version, policy_acknowledgements)
        values
          (${ids.registrationA}, ${ids.eventA}, ${ids.userA}, 'APPROVED', 'Registration A', ${`${ids.userA}@example.test`}, '2026-08-28', '{"codeOfConduct": true}'::jsonb),
          (${ids.registrationB}, ${ids.eventB}, ${ids.userA}, 'WAITLISTED', 'Registration B', ${`${ids.userA}@example.test`}, '2026-08-28', '{"codeOfConduct": true}'::jsonb)
      `);
      await tx.execute(sql`
        insert into judge_profiles (id, event_id, user_id, name)
        values
          (${ids.judgeA}, ${ids.eventA}, ${ids.userA}, 'Judge A'),
          (${ids.judgeB}, ${ids.eventB}, ${ids.userB}, 'Judge B')
      `);
      await tx.execute(sql`
        insert into judging_assignment_plans (id, event_id, generated_by_user_id)
        values
          (${ids.planA}, ${ids.eventA}, ${ids.userA}),
          (${ids.planB}, ${ids.eventB}, ${ids.userB})
      `);
      await tx.execute(sql`
        insert into judging_assignments (id, event_id, plan_id, submission_id, judge_profile_id)
        values
          (${ids.assignmentA}, ${ids.eventA}, ${ids.planA}, ${ids.submissionA}, ${ids.judgeA}),
          (${ids.assignmentB}, ${ids.eventB}, ${ids.planB}, ${ids.submissionB}, ${ids.judgeB})
      `);
      await tx.execute(sql`
        insert into judging_scores (id, event_id, assignment_id)
        values
          (${ids.scoreA}, ${ids.eventA}, ${ids.assignmentA}),
          (${ids.scoreB}, ${ids.eventB}, ${ids.assignmentB})
      `);
      await tx.execute(sql`
        insert into judging_reviews (id, event_id, submission_id)
        values
          (${ids.reviewA}, ${ids.eventA}, ${ids.submissionA}),
          (${ids.reviewB}, ${ids.eventB}, ${ids.submissionB})
      `);
      await tx.execute(sql`
        insert into judging_awards (id, event_id, track_id, submission_id, label, created_by_user_id)
        values
          (${ids.awardA}, ${ids.eventA}, ${ids.trackA}, ${ids.submissionA}, 'Award A', ${ids.userA}),
          (${ids.awardB}, ${ids.eventB}, ${ids.trackB}, ${ids.submissionB}, 'Award B', ${ids.userB})
      `);
      await tx.execute(sql`
        insert into contributions (id, event_id, submission_id, disposition, checkpoint_period, updated_by_user_id)
        values
          (${ids.contributionA}, ${ids.eventA}, ${ids.submissionA}, 'SPEC_CONTRIBUTION', '30_DAY', ${ids.userA}),
          (${ids.contributionB}, ${ids.eventB}, ${ids.submissionB}, 'SPEC_CONTRIBUTION', '30_DAY', ${ids.userB})
      `);
      await tx.execute(sql`
        insert into notifications (id, event_id, recipient_user_id, type, title, message, action_url, dedupe_key)
        values
          (${ids.notificationA}, ${ids.eventA}, ${ids.userA}, 'SUBMISSION_RECEIVED', 'Notification A', 'A', '/dashboard', ${`notification-a-${suffix}`}),
          (${ids.notificationB}, ${ids.eventB}, ${ids.userB}, 'SUBMISSION_RECEIVED', 'Notification B', 'B', '/dashboard', ${`notification-b-${suffix}`})
      `);
      await tx.execute(sql`
        insert into audit_logs (id, event_id, action, entity_type, entity_id, actor_user_id, changes)
        values
          (${ids.auditA}, ${ids.eventA}, 'ISOLATION_A', 'team', ${ids.teamA}, ${ids.userA}, '{}'::jsonb),
          (${ids.auditB}, ${ids.eventB}, 'ISOLATION_B', 'team', ${ids.teamB}, ${ids.userB}, '{}'::jsonb)
      `);

      const scopedCount = async (tableName: string, scopedEventId: string) => {
        const safeTableName = sql.raw(`"${tableName}"`);
        const result = await tx.execute(sql`select count(*)::int as count from ${safeTableName} where event_id = ${scopedEventId}`);
        return Number(result.rows[0]?.count ?? 0);
      };
      const scopedIdCount = async (tableName: string, scopedEventId: string, recordId: string) => {
        const safeTableName = sql.raw(`"${tableName}"`);
        const result = await tx.execute(sql`select count(*)::int as count from ${safeTableName} where event_id = ${scopedEventId} and id = ${recordId}`);
        return Number(result.rows[0]?.count ?? 0);
      };
      const scopedRecords = [
        ["teams", ids.teamA, ids.teamB],
        ["team_join_requests", ids.requestA, ids.requestB],
        ["team_members", `member-a-${suffix}`, `member-b-${suffix}`],
        ["resources", ids.resourceA, ids.resourceB],
        ["schedule_items", ids.scheduleA, ids.scheduleB],
        ["announcements", ids.announcementA, ids.announcementB],
        ["mentor_profiles", ids.mentorA, ids.mentorB],
        ["mentor_requests", ids.mentorRequestA, ids.mentorRequestB],
        ["onboarding_checklist_items", ids.onboardingA, ids.onboardingB],
        ["onboarding_checklist_completions", ids.completionA, ids.completionB],
        ["submissions", ids.submissionA, ids.submissionB],
        ["registrations", ids.registrationA, ids.registrationB],
        ["judging_assignments", ids.assignmentA, ids.assignmentB],
        ["judging_scores", ids.scoreA, ids.scoreB],
        ["judging_reviews", ids.reviewA, ids.reviewB],
        ["judging_awards", ids.awardA, ids.awardB],
        ["contributions", ids.contributionA, ids.contributionB],
        ["notifications", ids.notificationA, ids.notificationB],
        ["audit_logs", ids.auditA, ids.auditB],
      ] as const;
      for (const [tableName, recordA, recordB] of scopedRecords) {
        assert.equal(await scopedCount(tableName, ids.eventA), 1, `${tableName} should have one A record`);
        assert.equal(await scopedCount(tableName, ids.eventB), 1, `${tableName} should have one B record`);
        assert.equal(await scopedIdCount(tableName, ids.eventA, recordB), 0, `${tableName} must not leak B into A`);
        assert.equal(await scopedIdCount(tableName, ids.eventB, recordA), 0, `${tableName} must not leak A into B`);
      }

      const joined = await tx.execute(sql`
        select count(*)::int as count
        from submissions
        join teams on teams.id = submissions.team_id and teams.event_id = submissions.event_id
        where submissions.event_id = ${ids.eventA} and teams.id = ${ids.teamB}
      `);
      assert.equal(Number(joined.rows[0]?.count ?? 0), 0, "event-scoped joins must not cross events");

      const assertForeignKey = (statement: Parameters<typeof tx.execute>[0]) => assert.rejects(
        () => tx.transaction((savepoint) => savepoint.execute(statement)),
        /Failed query|foreign key|violates/i,
      );
      await assertForeignKey(sql`insert into team_join_requests (id, event_id, team_id, user_id) values (${`bad-request-${suffix}`}, ${ids.eventB}, ${ids.teamA}, ${ids.userB})`);
      await assertForeignKey(sql`insert into submissions (id, event_id, team_id) values (${`bad-submission-${suffix}`}, ${ids.eventB}, ${ids.teamA})`);
      await assertForeignKey(sql`insert into judging_assignments (id, event_id, plan_id, submission_id, judge_profile_id) values (${`bad-assignment-${suffix}`}, ${ids.eventB}, ${ids.planA}, ${ids.submissionB}, ${ids.judgeB})`);
      await assertForeignKey(sql`insert into judging_scores (id, event_id, assignment_id) values (${`bad-score-${suffix}`}, ${ids.eventB}, ${ids.assignmentA})`);
      await assertForeignKey(sql`insert into judging_reviews (id, event_id, submission_id) values (${`bad-review-${suffix}`}, ${ids.eventB}, ${ids.submissionA})`);
      await assertForeignKey(sql`insert into judging_awards (id, event_id, track_id, submission_id, label, created_by_user_id) values (${`bad-award-${suffix}`}, ${ids.eventB}, ${ids.trackB}, ${ids.submissionA}, 'Bad', ${ids.userB})`);
      await assertForeignKey(sql`insert into contributions (id, event_id, submission_id, disposition, checkpoint_period, updated_by_user_id) values (${`bad-contribution-${suffix}`}, ${ids.eventB}, ${ids.submissionA}, 'SPEC_CONTRIBUTION', '30_DAY', ${ids.userB})`);
      const notificationRecipientLeak = await tx.execute(sql`
        select count(*)::int as count
        from notifications
        where event_id = ${ids.eventB} and recipient_user_id = ${ids.userA}
      `);
      assert.equal(Number(notificationRecipientLeak.rows[0]?.count ?? 0), 0, "event B notification reads must not expose event A recipient rows");
      await assertForeignKey(sql`insert into schedule_items (id, event_id, title, description, starts_at, ends_at, timezone, type, track_id) values (${`bad-schedule-${suffix}`}, ${ids.eventB}, 'Bad', 'Bad', now(), now() + interval '1 hour', 'America/New_York', 'GENERAL', ${ids.trackA})`);
      await assertForeignKey(sql`insert into announcements (id, event_id, type, title, body, publish_at, expires_at, created_by_user_id) values (${`bad-announcement-${suffix}`}, ${ids.eventB}, 'GENERAL', 'Bad', 'Bad', now(), now() - interval '1 hour', ${ids.userB})`);
      const assertAvailabilityRejected = (...statements: Array<Parameters<typeof tx.execute>[0]>) => assert.rejects(
        () => tx.transaction(async (savepoint) => {
          for (const statement of statements) {
            await savepoint.execute(statement);
          }
          await savepoint.execute(sql`
            SET CONSTRAINTS
              events_availability_consistency_trigger,
              event_configs_availability_consistency_trigger
            IMMEDIATE
          `);
        }),
        /availability|registration cannot|call for proposals cannot/i,
      );
      await assertAvailabilityRejected(
        sql`update events set state = 'LIVE' where id = ${ids.eventA}`,
        sql`update event_configs set registration_open = true where event_id = ${ids.eventA}`,
      );
      await assertAvailabilityRejected(
        sql`update events set state = 'LIVE' where id = ${ids.eventA}`,
        sql`update event_configs set cfp_open = true where event_id = ${ids.eventA}`,
      );
      await assertAvailabilityRejected(
        sql`update events set state = 'DRAFT' where id = ${ids.eventA}`,
        sql`update event_configs set registration_open = true, cfp_open = true where event_id = ${ids.eventA}`,
      );
      await assert.rejects(
        () => tx.transaction((savepoint) => savepoint.execute(sql`insert into judging_awards (id, event_id, track_id, submission_id, label, status, created_by_user_id) values (${`duplicate-confirmed-award-${suffix}`}, ${ids.eventA}, ${ids.trackA}, ${ids.submissionA}, 'Duplicate', 'CONFIRMED', ${ids.userA})`)),
        /Failed query|duplicate key|unique constraint/i,
      );
      await assertForeignKey(sql`insert into registrations (id, event_id, user_id, status, name, email) values (${`duplicate-registration-${suffix}`}, ${ids.eventA}, ${ids.userA}, 'DRAFT', 'Duplicate', 'duplicate@example.test')`);
      await assertForeignKey(sql`insert into judging_assignments (id, event_id, plan_id, submission_id, judge_profile_id) values (${`duplicate-assignment-${suffix}`}, ${ids.eventA}, ${ids.planA}, ${ids.submissionA}, ${ids.judgeA})`);
      await assert.rejects(
        () => tx.execute(sql`update audit_logs set action = 'TAMPERED' where id = ${ids.auditA}`),
        (error: unknown) => {
          const wrapped = error as { cause?: { message?: string }; message?: string };
          return /append-only|audit logs/i.test(wrapped.cause?.message ?? wrapped.message ?? "");
        },
      );
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await client.end();
  }
});