import { Router, type IRouter } from "express";
import healthRouter from "./health";
import publicRouter from "./public";
import authenticatedRouter from "./authenticated";
import collaborationRouter from "./collaboration";
import mentoringRouter from "./mentoring";
import submissionsRouter from "./submissions";
import judgingRouter from "./judging";
import eventOperationsRouter from "./event-operations";
import { dispatchScheduledTransactionalEmails } from "../lib/email-reminders";

const router: IRouter = Router();

router.use(healthRouter);
router.get("/internal/email-reminders", async (req, res) => {
  const expected = process.env.CRON_SECRET?.trim();
  const authorization = req.get("authorization") ?? "";
  if (!expected || authorization !== `Bearer ${expected}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    await dispatchScheduledTransactionalEmails();
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ error: "Reminder dispatch failed; retry the scheduled invocation" });
  }
});
router.use(publicRouter);
router.use(authenticatedRouter);
router.use(collaborationRouter);
router.use(mentoringRouter);
router.use(submissionsRouter);
router.use(judgingRouter);
router.use(eventOperationsRouter);

export default router;
