import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTENT_SECURITY_POLICY,
  createRateLimiter,
  csrfProtection,
  isAllowedOrigin,
  sanitizeAuditChanges,
  securityHeaders,
  validateUrlFields,
} from "./security.ts";

function response() {
  const headers = new Map<string, string>();
  return {
    headers,
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { headers.set(name, value); return this; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

test("security headers include a restrictive CSP and browser hardening", () => {
  const res = response();
  securityHeaders({ secure: true } as never, res as never, () => undefined);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  assert.equal(res.headers.get("Content-Security-Policy"), CONTENT_SECURITY_POLICY);
  assert.match(CONTENT_SECURITY_POLICY, /object-src 'none'/);
  assert.match(CONTENT_SECURITY_POLICY, /script-src 'self'/);
  assert.doesNotMatch(CONTENT_SECURITY_POLICY, /script-src[^;]*unsafe-eval/);
});

test("CORS and CSRF origin policy rejects unconfigured browser origins", () => {
  const req = { protocol: "https", headers: { host: "app.example.test" } } as never;
  assert.equal(isAllowedOrigin("https://app.example.test", req), true);
  assert.equal(isAllowedOrigin("https://attacker.example.test", req), false);
  const res = response();
  let called = false;
  csrfProtection({ method: "POST", headers: { origin: "https://attacker.example.test", host: "app.example.test" }, protocol: "https" } as never, res as never, () => { called = true; });
  assert.equal(called, false);
  assert.equal(res.statusCode, 403);
});

test("CSRF allows originless API clients and same-origin browser mutations", () => {
  const sameOrigin = { method: "PATCH", headers: { origin: "https://app.example.test", host: "app.example.test" }, protocol: "https" } as never;
  let called = false;
  csrfProtection(sameOrigin, response() as never, () => { called = true; });
  assert.equal(called, true);
  called = false;
  csrfProtection({ method: "POST", headers: {}, protocol: "https", host: "app.example.test" } as never, response() as never, () => { called = true; });
  assert.equal(called, true);
});

test("rate limiter returns bounded 429 responses with Retry-After", () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 60_000, key: () => "test-client" });
  const req = { method: "POST" } as never;
  const first = response();
  let firstNext = false;
  limiter(req, first as never, () => { firstNext = true; });
  assert.equal(firstNext, true);
  const second = response();
  limiter(req, second as never, () => undefined);
  assert.equal(second.statusCode, 429);
  assert.equal(second.headers.has("Retry-After"), true);
});

test("URL fields allow HTTP(S) only and audit data is redacted", () => {
  const valid = { body: { demoUrl: "https://example.com/demo", screenshotUrls: ["http://example.com/image"] } };
  let validNext = false;
  validateUrlFields(valid as never, response() as never, () => { validNext = true; });
  assert.equal(validNext, true);
  const invalid = { body: { demoUrl: "javascript:alert(1)" } };
  const invalidRes = response();
  validateUrlFields(invalid as never, invalidRes as never, () => undefined);
  assert.equal(invalidRes.statusCode, 400);
  const safe = sanitizeAuditChanges({ email: "person@example.com", githubToken: "secret", title: "Visible context" });
  assert.equal(safe.email, "[redacted]");
  assert.equal(safe.githubToken, "[redacted]");
  assert.equal(safe.title, "Visible context");
});