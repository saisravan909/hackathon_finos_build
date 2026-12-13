import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import {
  corsOptions,
  createRateLimiter,
  csrfProtection,
  securityHeaders,
  validateUrlFields,
} from "./lib/security";
import { captureServerError } from "./lib/error-monitoring";
import { eventContextMiddleware } from "./lib/event-context";

const app: Express = express();
app.set("trust proxy", 1);
app.use(securityHeaders);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(cors(corsOptions()));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "25kb" }));
app.use(createRateLimiter({ windowMs: 60_000, max: 60 }));
app.use(csrfProtection);
app.use(eventContextMiddleware);
app.use(validateUrlFields);
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

const webDistDir = process.env.WEB_DIST_DIR
  ? resolve(process.cwd(), process.env.WEB_DIST_DIR)
  : null;

if (webDistDir) {
  const indexFile = join(webDistDir, "index.html");
  if (!existsSync(indexFile)) {
    throw new Error(`WEB_DIST_DIR does not contain a built index.html: ${webDistDir}`);
  }

  app.use(express.static(webDistDir, { index: "index.html" }));
  app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
    res.sendFile(indexFile);
  });
}

const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const statusCode = typeof error?.statusCode === "number" ? error.statusCode : typeof error?.status === "number" ? error.status : 500;
  if (statusCode >= 500) {
    logger.error({ err: error }, "Unhandled API error");
    captureServerError(error, {
      requestId: String(req.id),
      method: req.method,
      path: req.originalUrl,
      userId: (req as { dbUser?: { id: string } }).dbUser?.id,
    });
  }
  const message = statusCode >= 500 ? "Internal server error" : typeof error?.message === "string" ? error.message.slice(0, 300) : "Request failed";
  res.status(statusCode).json({
    error: message,
  });
};

app.use(errorHandler);

export default app;
