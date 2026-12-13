const baseUrl = process.env.SMOKE_BASE_URL?.trim().replace(/\/+$/, "");

if (!baseUrl) {
  throw new Error("SMOKE_BASE_URL must be set to the deployed web/API origin.");
}

const checks = [
  { path: "/", expected: 200, name: "web root" },
  { path: "/api/healthz", expected: 200, name: "health" },
  { path: "/api/readyz", expected: 200, name: "readiness" },
  { path: "/api/public/event", expected: 200, name: "public event" },
  { path: "/api/me", expected: 401, name: "protected endpoint rejection" },
];

for (const check of checks) {
  const response = await fetch(`${baseUrl}${check.path}`, {
    redirect: "manual",
  });
  if (response.status !== check.expected) {
    throw new Error(
      `${check.name} expected HTTP ${check.expected}, received ${response.status}`,
    );
  }
  console.info(`${check.name}: HTTP ${response.status}`);
}

const securityResponse = await fetch(`${baseUrl}/api/healthz`);
for (const header of [
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
]) {
  if (!securityResponse.headers.get(header)) {
    throw new Error(`Missing security header: ${header}`);
  }
}
console.info("security headers: present");

export {};