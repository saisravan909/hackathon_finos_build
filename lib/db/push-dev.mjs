import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run Drizzle push in production. Use pnpm --filter @workspace/db run db:migrate.");
  process.exit(1);
}

const args = ["drizzle-kit", "push", "--config", "./drizzle.config.ts"];
if (process.argv.includes("--force")) args.splice(2, 0, "--force");

const result = spawnSync("pnpm", ["exec", ...args], {
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  stdio: "inherit",
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);