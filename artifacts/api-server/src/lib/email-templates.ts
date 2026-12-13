export const emailTemplateKeys = [
  "registration_received",
  "registration_approved",
  "registration_waitlisted",
  "team_invitation",
  "team_join_accepted",
  "challenge_proposal_received",
  "challenge_needs_changes",
  "challenge_approved",
  "mentor_assigned",
  "submission_received",
  "submission_validation_issue",
  "deadline_reminder",
  "judge_assignment",
  "judging_reminder",
  "project_result",
  "contribution_30_day_reminder",
] as const;

export type EmailTemplateKey = (typeof emailTemplateKeys)[number];

export type EmailContext = {
  eventName: string;
  brandIdentity?: string | null;
  legalText?: string | null;
  recipientName?: string | null;
  actionPath?: string;
  teamName?: string | null;
  proposalTitle?: string | null;
  mentorName?: string | null;
  projectTitle?: string | null;
  deadlineDate?: string | null;
  remainingAssignments?: number | null;
  resultLabel?: string | null;
  milestone?: string | null;
};

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

const defaultActionPaths: Partial<Record<EmailTemplateKey, string>> = {
  registration_received: "/dashboard",
  registration_approved: "/dashboard",
  registration_waitlisted: "/dashboard",
  team_invitation: "/teams",
  team_join_accepted: "/dashboard",
  challenge_proposal_received: "/dashboard",
  challenge_needs_changes: "/propose-challenge",
  challenge_approved: "/challenges",
  mentor_assigned: "/mentor-help",
  submission_received: "/dashboard",
  submission_validation_issue: "/dashboard",
  deadline_reminder: "/dashboard",
  judge_assignment: "/judge",
  judging_reminder: "/judge",
  project_result: "/projects",
  contribution_30_day_reminder: "/projects",
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function recipientName(context: EmailContext): string {
  return context.recipientName?.trim() || "there";
}

function appUrl(path: string): string {
  const configured = process.env.APP_URL?.trim();
  if (!configured) return path;
  try {
    const url = new URL(path, configured.endsWith("/") ? configured : `${configured}/`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return path;
    return url.toString();
  } catch {
    return path;
  }
}

function templateCopy(template: EmailTemplateKey, context: EmailContext) {
  const name = recipientName(context);
  const event = context.eventName;
  const team = context.teamName?.trim() || "your team";
  const proposal = context.proposalTitle?.trim() || "your challenge proposal";
  const mentor = context.mentorName?.trim() || "a mentor";
  const project = context.projectTitle?.trim() || "your project";
  const deadline = context.deadlineDate?.trim() || "the published deadline";
  const result = context.resultLabel?.trim() || "an event result";
  const milestone = context.milestone?.trim() || "your 30-day contribution milestone";
  const remaining = context.remainingAssignments ?? 0;

  const copies: Record<EmailTemplateKey, {
    subject: string;
    headline: string;
    paragraphs: string[];
    cta: string;
  }> = {
    registration_received: {
      subject: `${event}: registration received`,
      headline: "Registration received",
      paragraphs: [`Hi ${name},`, `We received your registration for ${event}. Organizers will review it and update you when the status changes.`],
      cta: "Open your workspace",
    },
    registration_approved: {
      subject: `${event}: registration approved`,
      headline: "You’re approved to participate",
      paragraphs: [`Hi ${name},`, `Your registration for ${event} has been approved. Open your workspace to complete onboarding and join the build.`],
      cta: "Open your workspace",
    },
    registration_waitlisted: {
      subject: `${event}: registration update`,
      headline: "You’re on the waitlist",
      paragraphs: [`Hi ${name},`, `Your registration for ${event} is currently waitlisted. We’ll contact you if a place becomes available.`],
      cta: "View your registration",
    },
    team_invitation: {
      subject: `${event}: team invitation`,
      headline: `You’ve been invited to ${team}`,
      paragraphs: [`Hi ${name},`, `You have a new team invitation for ${team}. Open your workspace to review the team and respond.`],
      cta: "Review the invitation",
    },
    team_join_accepted: {
      subject: `${event}: team join accepted`,
      headline: `Welcome to ${team}`,
      paragraphs: [`Hi ${name},`, `Your request to join ${team} was accepted. Coordinate with your teammates and choose a challenge together.`],
      cta: "Open your team workspace",
    },
    challenge_proposal_received: {
      subject: `${event}: challenge proposal received`,
      headline: "Challenge proposal received",
      paragraphs: [`Hi ${name},`, `We received ${proposal} for review. Organizers will follow up when the review status changes.`],
      cta: "View your proposal",
    },
    challenge_needs_changes: {
      subject: `${event}: challenge proposal needs changes`,
      headline: "A challenge proposal needs changes",
      paragraphs: [`Hi ${name},`, `Organizers reviewed ${proposal} and requested changes. Open the proposal workspace to see the private review notes and update it.`],
      cta: "Update your proposal",
    },
    challenge_approved: {
      subject: `${event}: challenge proposal approved`,
      headline: "Challenge proposal approved",
      paragraphs: [`Hi ${name},`, `${proposal} was approved for the next publishing step. Organizers will make it available to participants when the brief is ready.`],
      cta: "View challenge proposals",
    },
    mentor_assigned: {
      subject: `${event}: mentor assigned`,
      headline: "A mentor has been assigned",
      paragraphs: [`Hi ${name},`, `${mentor} has been assigned to help with your team’s mentor request. Open the mentoring workspace to coordinate next steps.`],
      cta: "Open mentoring",
    },
    submission_received: {
      subject: `${event}: submission received`,
      headline: "Submission received",
      paragraphs: [`Hi ${name},`, `We received ${project} for ${event}. Your submission is now available for organizer validation and judging.`],
      cta: "View your submission",
    },
    submission_validation_issue: {
      subject: `${event}: submission validation needs attention`,
      headline: "Submission validation found an issue",
      paragraphs: [`Hi ${name},`, `Automated validation found an issue in ${project}. Review the validation details in your workspace and resolve failures before submitting.`],
      cta: "Review validation",
    },
    deadline_reminder: {
      subject: `${event}: submission deadline reminder`,
      headline: "Submission deadline reminder",
      paragraphs: [`Hi ${name},`, `Your team’s submission deadline is ${deadline}. Make sure the required fields are complete, validation has run, and the final submission is sent.`],
      cta: "Open your submission",
    },
    judge_assignment: {
      subject: `${event}: judging assignment`,
      headline: "You have a new judging assignment",
      paragraphs: [`Hi ${name},`, `A project has been assigned to you for judging. Review the project only through the judge workspace and declare any conflict before scoring.`],
      cta: "Open judge workspace",
    },
    judging_reminder: {
      subject: `${event}: judging reminder`,
      headline: "Judging work remains",
      paragraphs: [`Hi ${name},`, `You have ${remaining} judging assignment${remaining === 1 ? "" : "s"} remaining for ${event}. Please complete them by the organizer’s judging deadline.`],
      cta: "Continue judging",
    },
    project_result: {
      subject: `${event}: project result`,
      headline: "Your project result is available",
      paragraphs: [`Hi ${name},`, `${project} received ${result}. Thank you for building open infrastructure and sharing the work with the community.`],
      cta: "View public results",
    },
    contribution_30_day_reminder: {
      subject: `${event}: 30-day contribution reminder`,
      headline: "Your 30-day contribution checkpoint is coming up",
      paragraphs: [`Hi ${name},`, `It’s time to review ${project} and make progress toward ${milestone}. Record the latest contribution status and links with your team.`],
      cta: "View contribution guidance",
    },
  };

  return copies[template];
}

export function renderEmail(template: EmailTemplateKey, context: EmailContext): RenderedEmail {
  const copy = templateCopy(template, context);
  const actionPath = context.actionPath ?? defaultActionPaths[template] ?? "/";
  const actionUrl = appUrl(actionPath);
  const safeParagraphs = copy.paragraphs.map(escapeHtml);
  const text = [...copy.paragraphs, `${copy.cta}: ${actionUrl}`, `— ${context.eventName}`].join("\n\n");
  const html = [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>',
    '<body style="margin:0;background:#f4f3ef;color:#172235;font-family:Arial,Helvetica,sans-serif;line-height:1.6">',
    '<main style="max-width:600px;margin:0 auto;padding:32px 20px">',
    '<div style="border-top:4px solid #2389a3;background:#172235;color:#fff;padding:20px 24px">',
    `<p style="margin:0;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#8bd1df">${escapeHtml(context.brandIdentity ?? context.eventName)}</p>`,
    `<h1 style="margin:12px 0 0;font-size:28px;line-height:1.15">${escapeHtml(copy.headline)}</h1>`,
    "</div>",
    '<section style="background:#fff;padding:24px">',
    safeParagraphs.map((paragraph) => `<p style="margin:0 0 16px">${paragraph}</p>`).join(""),
    `<p style="margin:24px 0"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#2389a3;color:#fff;padding:12px 18px;text-decoration:none;font-weight:700">${escapeHtml(copy.cta)}</a></p>`,
    `<p style="margin:24px 0 0;border-top:1px solid #ddd;padding-top:16px;font-size:12px;color:#667085">${escapeHtml(context.legalText ?? "Official event details are configurable.")}</p>`,
    "</section></main></body></html>",
  ].join("");
  return { subject: copy.subject, text, html };
}

export function emailTransportForEnvironment(env: NodeJS.ProcessEnv = process.env): "resend" | "log" | "noop" {
  const configured = env.EMAIL_TRANSPORT?.trim().toLowerCase();
  if (configured === "resend" || configured === "log" || configured === "noop") return configured;
  if (env.NODE_ENV === "test") return "noop";
  if (env.NODE_ENV === "production") return "resend";
  return "log";
}

export function normalizeEmailRecipient(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
}

export function emailDedupeKey(template: EmailTemplateKey, entityId: string, recipient: string, version = "1"): string {
  return `${template}:${entityId}:${normalizeEmailRecipient(recipient) ?? recipient.trim().toLowerCase()}:v${version}`;
}