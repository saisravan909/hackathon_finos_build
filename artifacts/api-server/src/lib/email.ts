import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  db,
  emailDeliveriesTable,
  eventConfigsTable,
  eventsTable,
  teamMembersTable,
  usersTable,
  type EmailDelivery,
} from "@workspace/db";
import { logger } from "./logger";
import {
  emailTransportForEnvironment,
  normalizeEmailRecipient,
  renderEmail,
  type EmailContext,
  type EmailTemplateKey,
} from "./email-templates";
export {
  emailDedupeKey,
  emailTemplateKeys,
  emailTransportForEnvironment,
  normalizeEmailRecipient,
  renderEmail,
  type EmailContext,
  type EmailTemplateKey,
} from "./email-templates";

export type TransactionalEmailRequest = {
  eventId: string;
  template: EmailTemplateKey;
  to: string;
  dedupeKey: string;
  context: EmailContext;
};

async function sendWithTransport(delivery: EmailDelivery): Promise<string | null> {
  const selected = emailTransportForEnvironment();
  if (selected === "noop") {
    logger.debug({ template: delivery.templateKey, dedupeKey: delivery.dedupeKey }, "Transactional email suppressed in test transport");
    return "test-noop";
  }
  if (selected === "log") {
    logger.info({
      email: {
        to: delivery.recipient,
        subject: delivery.subject,
        template: delivery.templateKey,
        text: delivery.textBody,
      },
    }, "Development transactional email");
    return "development-log";
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new Error("EMAIL_TRANSPORT=resend requires RESEND_API_KEY and EMAIL_FROM");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [delivery.recipient],
      subject: delivery.subject,
      html: delivery.htmlBody,
      text: delivery.textBody,
    }),
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Resend returned ${response.status}: ${message.slice(0, 300)}`);
  }
  const result = await response.json() as { id?: string };
  return result.id ?? null;
}

async function deliver(delivery: EmailDelivery): Promise<void> {
  const now = new Date();
  const [claimed] = await db
    .update(emailDeliveriesTable)
    .set({ status: "SENDING", attempts: delivery.attempts + 1, updatedAt: now })
    .where(and(eq(emailDeliveriesTable.id, delivery.id), eq(emailDeliveriesTable.status, "PENDING")))
    .returning();
  if (!claimed) return;
  try {
    const providerMessageId = await sendWithTransport(claimed);
    await db.update(emailDeliveriesTable)
      .set({ status: "SENT", providerMessageId, sentAt: new Date(), updatedAt: new Date(), lastError: null })
      .where(eq(emailDeliveriesTable.id, claimed.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.update(emailDeliveriesTable)
      .set({ status: "FAILED", lastError: message.slice(0, 1000), updatedAt: new Date() })
      .where(eq(emailDeliveriesTable.id, claimed.id));
    logger.error({ err: error, template: claimed.templateKey, dedupeKey: claimed.dedupeKey }, "Transactional email delivery failed");
  }
}

export async function queueTransactionalEmail(request: TransactionalEmailRequest): Promise<void> {
  const to = normalizeEmailRecipient(request.to);
  if (!to) {
    logger.warn({ template: request.template, dedupeKey: request.dedupeKey }, "Skipping transactional email with invalid recipient");
    return;
  }
  const rendered = renderEmail(request.template, request.context);
  const [delivery] = await db.insert(emailDeliveriesTable).values({
    id: randomUUID(),
    eventId: request.eventId,
    dedupeKey: request.dedupeKey,
    templateKey: request.template,
    recipient: to,
    subject: rendered.subject,
    textBody: rendered.text,
    htmlBody: rendered.html,
  }).onConflictDoNothing({ target: emailDeliveriesTable.dedupeKey }).returning();
  if (!delivery) return;
  void deliver(delivery).catch((error) => {
    logger.error({ err: error, deliveryId: delivery.id }, "Transactional email dispatch failed");
  });
}

export async function queueEventEmail(request: {
  eventId: string;
  template: EmailTemplateKey;
  to: string;
  dedupeKey: string;
  context: Omit<EmailContext, "eventName">;
}): Promise<void> {
  try {
    const [event] = await db
      .select({ name: eventsTable.name, branding: eventConfigsTable.branding })
      .from(eventsTable)
      .leftJoin(eventConfigsTable, eq(eventConfigsTable.eventId, eventsTable.id))
      .where(eq(eventsTable.id, request.eventId))
      .limit(1);
    await queueTransactionalEmail({
      ...request,
      context: {
        ...request.context,
        eventName: event?.name ?? "Open Finance Build Lab",
        brandIdentity: event?.branding?.footerIdentity ?? null,
        legalText: event?.branding?.legalText ?? null,
      },
    });
  } catch (error) {
    logger.error({ err: error, template: request.template, dedupeKey: request.dedupeKey }, "Transactional email queue failed");
  }
}

export async function queueTeamEmail(request: {
  eventId: string;
  teamId: string;
  template: EmailTemplateKey;
  dedupeKey: string;
  context: Omit<EmailContext, "eventName">;
}): Promise<void> {
  try {
    const members = await db
      .select({ userId: usersTable.id, email: usersTable.email, name: usersTable.displayName })
      .from(teamMembersTable)
      .innerJoin(usersTable, eq(usersTable.id, teamMembersTable.userId))
      .where(and(eq(teamMembersTable.teamId, request.teamId), eq(teamMembersTable.active, true)));
    await Promise.all(members.map((member) => queueEventEmail({
      eventId: request.eventId,
      template: request.template,
      to: member.email,
      dedupeKey: `${request.dedupeKey}:${member.userId}`,
      context: { ...request.context, recipientName: member.name },
    })));
  } catch (error) {
    logger.error({ err: error, template: request.template, teamId: request.teamId }, "Team transactional email queue failed");
  }
}

export async function resumePendingTransactionalEmails(): Promise<void> {
  const pending = await db.select().from(emailDeliveriesTable)
    .where(inArray(emailDeliveriesTable.status, ["PENDING", "SENDING"]));
  for (const delivery of pending) {
    if (delivery.status === "SENDING") {
      await db.update(emailDeliveriesTable)
        .set({ status: "PENDING", updatedAt: new Date() })
        .where(eq(emailDeliveriesTable.id, delivery.id));
    }
    void deliver({ ...delivery, status: "PENDING" }).catch((error) => {
      logger.error({ err: error, deliveryId: delivery.id }, "Pending transactional email recovery failed");
    });
  }
}