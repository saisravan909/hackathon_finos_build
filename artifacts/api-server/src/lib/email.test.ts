import assert from "node:assert/strict";
import test from "node:test";
import {
  emailDedupeKey,
  emailTemplateKeys,
  emailTransportForEnvironment,
  normalizeEmailRecipient,
  renderEmail,
} from "./email-templates.ts";

const context = {
  eventName: "Open Finance Build Lab",
  brandIdentity: "FINOS · Open Finance Build Lab",
  legalText: "Official FINOS hackathon initiative.",
  recipientName: "Avery",
  teamName: "The Builders",
  proposalTitle: "Shared settlement rails",
  mentorName: "Morgan",
  projectTitle: "Public liquidity map",
  deadlineDate: "August 30, 2026",
  remainingAssignments: 2,
  resultLabel: "a finalist",
  milestone: "an issue or pull request in the target project",
};

test("renders every lifecycle template with accessible HTML and plain text", () => {
  for (const template of emailTemplateKeys) {
    const rendered = renderEmail(template, context);
    assert.ok(rendered.subject.length > 0);
    assert.match(rendered.html, /^<!doctype html>/);
    assert.match(rendered.html, /lang="en"/);
    assert.match(rendered.html, /<h1/);
    assert.match(rendered.text, /Open Finance Build Lab/);
    assert.match(rendered.text, /Open Finance Build Lab|workspace|results|judging/i);
  }
});

test("escapes participant-controlled values in HTML and keeps links internal", () => {
  const rendered = renderEmail("project_result", {
    eventName: "Event <script>alert(1)</script>",
    recipientName: '<img src=x onerror="alert(1)">',
    projectTitle: 'Project "quoted" & shared',
    resultLabel: "a finalist",
    actionPath: "/projects/project-1",
  });
  assert.doesNotMatch(rendered.html, /<script>|<img|onerror="/i);
  assert.match(rendered.html, /&lt;script&gt;/);
  assert.match(rendered.html, /href="\/projects\/project-1"/);
});

test("uses a no-op transport in tests and Resend only when explicitly configured", () => {
  assert.equal(emailTransportForEnvironment({ NODE_ENV: "test" }), "noop");
  assert.equal(emailTransportForEnvironment({ NODE_ENV: "development" }), "log");
  assert.equal(emailTransportForEnvironment({ NODE_ENV: "production" }), "resend");
  assert.equal(emailTransportForEnvironment({ NODE_ENV: "production", EMAIL_TRANSPORT: "noop" }), "noop");
});

test("normalizes recipients and creates stable dedupe keys", () => {
  assert.equal(normalizeEmailRecipient("  Avery@Example.COM "), "avery@example.com");
  assert.equal(normalizeEmailRecipient("not-an-email"), null);
  assert.equal(
    emailDedupeKey("submission_received", "submission-1", " Avery@Example.com "),
    "submission_received:submission-1:avery@example.com:v1",
  );
  assert.equal(
    emailDedupeKey("submission_received", "submission-1", "avery@example.com"),
    emailDedupeKey("submission_received", "submission-1", " AVERY@example.com "),
  );
});