import type { NextFunction, Request, RequestHandler, Response } from "express";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const DEFAULT_WINDOW_MS = 60_000;
const MAX_RATE_BUCKETS = 10_000;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://frontend-api.clerk.dev",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://img.clerk.com https://*.clerk.com",
  "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://frontend-api.clerk.dev wss://*.clerk.accounts.dev",
  "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com",
  "worker-src 'self' blob:",
  "media-src 'self'",
].join("; ");

function firstHeader(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim() || undefined;
}

export function requestOrigin(req: Request): string | undefined {
  const protocol = firstHeader(req.headers["x-forwarded-proto"]) ?? req.protocol;
  const host = firstHeader(req.headers["x-forwarded-host"]) ?? req.headers.host;
  return protocol && host ? `${protocol}://${host}` : undefined;
}

function configuredOrigins(): Set<string> {
  const values = [
    process.env.APP_URL,
    ...(process.env.APP_ORIGINS ?? "").split(","),
  ];
  return new Set(values.map((value) => value?.trim().replace(/\/+$/, "")).filter(Boolean) as string[]);
}

export function isAllowedOrigin(origin: string | undefined, req?: Request): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, "");
  if (configuredOrigins().has(normalized)) return true;
  if (req && requestOrigin(req) === normalized) return true;
  if (process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) return true;
  return false;
}

export function corsOptions() {
  return {
    credentials: true,
    methods: ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Requested-With"],
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      callback(null, isAllowedOrigin(origin));
    },
  };
}

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  if (process.env.NODE_ENV === "production" && req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (!WRITE_METHODS.has(req.method)) {
    next();
    return;
  }
  const origin = firstHeader(req.headers.origin);
  const referer = firstHeader(req.headers.referer);
  let requestOriginValue = origin;
  if (!requestOriginValue && referer) {
    try {
      requestOriginValue = new URL(referer).origin;
    } catch {
      res.status(403).json({ error: "Request origin could not be verified" });
      return;
    }
  }
  // Requests without browser origin headers are allowed for native/API clients;
  // browsers sending Clerk cookies include Origin or Referer.
  if (requestOriginValue && !isAllowedOrigin(requestOriginValue, req)) {
    res.status(403).json({ error: "Request origin is not allowed" });
    return;
  }
  next();
}

type RateBucket = { count: number; resetAt: number };

export function createRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  max = 60,
  key = (req: Request) => firstHeader(req.headers["x-forwarded-for"]) ?? req.ip ?? "unknown",
}: {
  windowMs?: number;
  max?: number;
  key?: (req: Request) => string;
} = {}): RequestHandler {
  const buckets = new Map<string, RateBucket>();
  let lastCleanup = 0;
  return (req, res, next) => {
    if (!WRITE_METHODS.has(req.method)) {
      next();
      return;
    }
    const now = Date.now();
    if (now - lastCleanup > windowMs) {
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
      lastCleanup = now;
    }
    if (buckets.size >= MAX_RATE_BUCKETS && !buckets.has(req.ip ?? "unknown")) {
      res.status(429).setHeader("Retry-After", String(Math.ceil(windowMs / 1000))).json({ error: "Too many requests" });
      return;
    }
    const bucketKey = key(req);
    const bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= max) {
      res.status(429).setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000))).json({ error: "Too many requests" });
      return;
    }
    bucket.count += 1;
    next();
  };
}

const URL_FIELD = /urls?$/i;

function hasUnsafeUrlFields(value: unknown, key?: string, depth = 0): boolean {
  if (depth > 5 || value == null) return false;
  if (key && URL_FIELD.test(key)) {
    const values = Array.isArray(value) ? value : [value];
    return values.some((candidate) => {
      if (typeof candidate !== "string" || !candidate.trim()) return true;
      try {
        const parsed = new URL(candidate);
        return !["http:", "https:"].includes(parsed.protocol) || Boolean(parsed.username || parsed.password);
      } catch {
        return true;
      }
    });
  }
  if (Array.isArray(value)) return value.some((item) => hasUnsafeUrlFields(item, undefined, depth + 1));
  if (typeof value === "object") return Object.entries(value).some(([childKey, childValue]) => hasUnsafeUrlFields(childValue, childKey, depth + 1));
  return false;
}

export function validateUrlFields(req: Request, res: Response, next: NextFunction): void {
  if (hasUnsafeUrlFields(req.body)) {
    res.status(400).json({ error: "URL fields must use an HTTP or HTTPS URL" });
    return;
  }
  next();
}

const SENSITIVE_AUDIT_KEY = /(token|secret|password|cookie|authorization|credential|github|email|accessibility|reviewer.?notes|notes|reason|contact)/i;

export function sanitizeAuditChanges(value: Record<string, unknown>): Record<string, unknown> {
  const sanitize = (candidate: unknown, key = "", depth = 0): unknown => {
    if (SENSITIVE_AUDIT_KEY.test(key)) return "[redacted]";
    if (depth > 3) return "[truncated]";
    if (typeof candidate === "string") return candidate.length > 240 ? `${candidate.slice(0, 239)}…` : candidate;
    if (Array.isArray(candidate)) return candidate.slice(0, 20).map((item) => sanitize(item, key, depth + 1));
    if (candidate && typeof candidate === "object") {
      return Object.fromEntries(Object.entries(candidate).slice(0, 40).map(([childKey, childValue]) => [childKey, sanitize(childValue, childKey, depth + 1)]));
    }
    return candidate;
  };
  return sanitize(value) as Record<string, unknown>;
}
