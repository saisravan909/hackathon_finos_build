import app from "./app";
import { logger } from "./lib/logger";
import { resumePendingTransactionalEmails } from "./lib/email";
import { dispatchScheduledTransactionalEmails } from "./lib/email-reminders";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  void resumePendingTransactionalEmails().catch((error) => {
    logger.error({ err: error }, "Transactional email recovery failed");
  });
  const intervalMs = Number(process.env.EMAIL_REMINDER_INTERVAL_MS ?? 15 * 60 * 1000);
  if (Number.isFinite(intervalMs) && intervalMs >= 60_000) {
    const reminderTimer = setInterval(() => {
      void dispatchScheduledTransactionalEmails().catch((error) => {
        logger.error({ err: error }, "Email reminder scheduler invocation failed");
      });
    }, intervalMs);
    reminderTimer.unref();
  } else {
    logger.warn({ intervalMs }, "Email reminder scheduler disabled because EMAIL_REMINDER_INTERVAL_MS is invalid");
  }
});
