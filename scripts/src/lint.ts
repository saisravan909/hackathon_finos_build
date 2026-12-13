import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const filesToCheck = [
  "vercel.json",
  "artifacts/api-server/src",
  "artifacts/open-finance-build-lab/src",
  "lib",
  "scripts/src",
];

const sourceExtensions = new Set([".ts", ".tsx", ".mjs", ".json"]);
const forbiddenSecretPatterns = [
  /(?:password|secret|api[_-]?key)\s*[:=]\s*["'][^"'$]{8,}["']/i,
  /-----BEGIN [A-Z ]+ PRIVATE KEY-----/i,
];
const hardcodedOriginPattern = /https?:\/\/[^/\s"']+/i;

async function collectFiles(relativePath: string): Promise<string[]> {
  const absolutePath = path.join(root, relativePath);
  const fileStat = await stat(absolutePath);
  if (fileStat.isFile()) return [relativePath];

  const entries = await readdir(absolutePath, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .filter((entry) => !["node_modules", "dist", ".git"].includes(entry.name))
      .map((entry) => collectFiles(path.join(relativePath, entry.name))),
  );
  return nested.flat();
}

const files = (await Promise.all(filesToCheck.map(collectFiles)))
  .flat()
  .filter((file) => sourceExtensions.has(path.extname(file)));
const errors: string[] = [];

for (const file of files) {
  const content = await readFile(path.join(root, file), "utf8");
  for (const pattern of forbiddenSecretPatterns) {
    if (pattern.test(content)) errors.push(`${file}: possible hardcoded secret`);
  }
  if (file === "vercel.json" && hardcodedOriginPattern.test(content)) {
    errors.push(`${file}: deployment config contains a hardcoded origin`);
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.info(`Deployment lint passed for ${files.length} source/config files.`);
