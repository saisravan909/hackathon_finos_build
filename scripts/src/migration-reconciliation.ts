import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export type MigrationHistoryRow = {
  hash: string;
  createdAt: number;
};

export type MigrationManifestEntry = {
  tag: string;
  folderMillis: number;
  hash: string;
  sql: string;
};

export type MigrationCatalog = {
  enumLabels: Map<string, string[]>;
  tableNames: Set<string>;
  history: MigrationHistoryRow[];
};

export type SchemaMarkers = {
  tables: Set<string>;
  types: Set<string>;
  columns: Set<string>;
  constraints: Set<string>;
  indexes: Set<string>;
  triggers: Set<string>;
  functions: Set<string>;
};

export const REQUIRED_LATER_ENUM_LABELS = ["SCHEDULE_UPDATED", "ANNOUNCEMENT_PUBLISHED"];

export type BaselineAssessment = "clean" | "tracked" | "reconcile";

type Journal = {
  entries: Array<{
    tag: string;
    when: number;
    breakpoints: boolean;
  }>;
};

export function loadMigrationManifest(migrationsFolder: string): MigrationManifestEntry[] {
  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;
  const tags = journal.entries.map((entry) => entry.tag);
  if (new Set(tags).size !== tags.length) {
    throw new Error("Migration journal contains duplicate tags");
  }

  const sqlFiles = readdirSync(migrationsFolder)
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort();
  const journalFiles = tags.map((tag) => `${tag}.sql`).sort();
  if (sqlFiles.length !== journalFiles.length || sqlFiles.some((file, index) => file !== journalFiles[index])) {
    throw new Error("Migration SQL files and the migration journal are out of sync");
  }

  const entries = journal.entries.map((entry) => {
    const sql = readFileSync(path.join(migrationsFolder, `${entry.tag}.sql`), "utf8");
    return {
      tag: entry.tag,
      folderMillis: entry.when,
      hash: createHash("sha256").update(sql).digest("hex"),
      sql,
    };
  });
  for (let index = 1; index < entries.length; index += 1) {
    if (entries[index].folderMillis <= entries[index - 1].folderMillis) {
      throw new Error("Migration journal timestamps must be strictly increasing");
    }
  }
  return entries;
}

export function baselineObjects(baseline: MigrationManifestEntry): {
  enumLabels: Map<string, string[]>;
  tableNames: Set<string>;
} {
  const enumLabels = new Map<string, string[]>();
  for (const match of baseline.sql.matchAll(/CREATE TYPE "public"\."([^"]+)" AS ENUM\(([^)]*)\)/g)) {
    enumLabels.set(
      match[1],
      [...match[2].matchAll(/'([^']+)'/g)].map((value) => value[1]),
    );
  }
  const tableNames = new Set(
    [...baseline.sql.matchAll(/CREATE TABLE "([^"]+)"/g)].map((match) => match[1]),
  );
  return { enumLabels, tableNames };
}

export function laterSchemaMarkers(manifest: MigrationManifestEntry[]): SchemaMarkers {
  const sql = manifest.slice(1).map((entry) => entry.sql).join("\n");
  const collect = (pattern: RegExp): Set<string> =>
    new Set([...sql.matchAll(pattern)].map((match) => match[1]));
  const columns = new Set<string>();
  for (const match of sql.matchAll(
    /ALTER TABLE\s+"([^"]+)"\s+ADD COLUMN(?:\s+IF NOT EXISTS)?\s+"([^"]+)"/gi,
  )) {
    columns.add(`${match[1]}.${match[2]}`);
  }
  const indexes = new Set<string>();
  for (const match of sql.matchAll(
    /(?:CREATE\s+(?:UNIQUE\s+)?INDEX\s+"([^"]+)"|DROP\s+INDEX(?:\s+IF\s+EXISTS)?\s+"([^"]+)")/gi,
  )) {
    const name = match[1] ?? match[2];
    if (match[1]) indexes.add(name);
    else indexes.delete(name);
  }
  return {
    tables: collect(/CREATE TABLE\s+"([^"]+)"/gi),
    types: collect(/CREATE TYPE\s+(?:"[^"]+"\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s+AS ENUM/gi),
    columns,
    constraints: collect(/ADD CONSTRAINT\s+"([^"]+)"/gi),
    indexes,
    triggers: collect(/CREATE\s+(?:CONSTRAINT\s+)?TRIGGER\s+"?([A-Za-z_][A-Za-z0-9_]*)"?/gi),
    functions: collect(/CREATE\s+(?:OR REPLACE\s+)?FUNCTION\s+"?([A-Za-z_][A-Za-z0-9_]*)"?/gi),
  };
}

export function schemaMarkersComplete(expected: SchemaMarkers, present: SchemaMarkers): boolean {
  const keys: Array<keyof SchemaMarkers> = [
    "tables",
    "types",
    "columns",
    "constraints",
    "indexes",
    "triggers",
    "functions",
  ];
  return keys.every((key) => [...expected[key]].every((name) => present[key].has(name)));
}

export function laterSchemaComplete(
  expected: SchemaMarkers,
  present: SchemaMarkers,
  notificationLabels: Set<string>,
): boolean {
  return schemaMarkersComplete(expected, present)
    && REQUIRED_LATER_ENUM_LABELS.every((label) => notificationLabels.has(label));
}

function arraysEqual(left: string[] | undefined, right: string[]): boolean {
  return Boolean(left) && left!.length === right.length && left!.every((value, index) => value === right[index]);
}

export function assessBaseline(
  catalog: MigrationCatalog,
  baseline: MigrationManifestEntry,
): BaselineAssessment {
  const expected = baselineObjects(baseline);
  const presentObjectCount = catalog.enumLabels.size + catalog.tableNames.size;
  const brandModeLabels = catalog.enumLabels.get("brand_mode");

  if (!brandModeLabels) {
    if (presentObjectCount > 0) {
      throw new Error("Database contains a partial baseline schema but is missing the brand_mode enum; refusing to guess its migration state");
    }
    if (catalog.history.length > 0) {
      throw new Error("Database has migration history but no brand_mode enum; refusing to continue with inconsistent history");
    }
    return "clean";
  }

  const expectedBrandMode = expected.enumLabels.get("brand_mode") ?? [];
  if (!arraysEqual(brandModeLabels, expectedBrandMode)) {
    throw new Error(`Incompatible brand_mode enum: expected [${expectedBrandMode.join(", ")}], found [${brandModeLabels.join(", ")}]`);
  }

  const missingTypes = [...expected.enumLabels.keys()].filter((name) => !catalog.enumLabels.has(name));
  const missingTables = [...expected.tableNames].filter((name) => !catalog.tableNames.has(name));
  if (missingTypes.length > 0 || missingTables.length > 0) {
    throw new Error(`Database has a partial baseline schema; missing types [${missingTypes.join(", ")}] and tables [${missingTables.join(", ")}]`);
  }

  const matchingBaselineRows = catalog.history.filter((row) => row.hash === baseline.hash);
  if (matchingBaselineRows.length > 1) {
    throw new Error("Migration history contains duplicate baseline entries");
  }
  if (matchingBaselineRows.length === 1) {
    if (matchingBaselineRows[0].createdAt !== baseline.folderMillis) {
      throw new Error("Migration history contains a baseline checksum with the wrong timestamp");
    }
    return "tracked";
  }
  return "reconcile";
}

export function assertMigrationHistoryValid(
  history: MigrationHistoryRow[],
  manifest: MigrationManifestEntry[],
): void {
  const byTimestamp = new Map(manifest.map((entry) => [entry.folderMillis, entry]));
  const seen = new Set<number>();
  for (const row of history) {
    const migration = byTimestamp.get(row.createdAt);
    if (!migration) {
      throw new Error(`Migration history contains an unknown timestamp: ${row.createdAt}`);
    }
    if (migration.hash !== row.hash) {
      throw new Error(`Migration checksum mismatch for ${migration.tag}`);
    }
    if (seen.has(row.createdAt)) {
      throw new Error(`Migration history contains a duplicate entry for ${migration.tag}`);
    }
    seen.add(row.createdAt);
  }
}

export function assertMigrationHistoryComplete(
  history: MigrationHistoryRow[],
  manifest: MigrationManifestEntry[],
): void {
  assertMigrationHistoryValid(history, manifest);
  const seen = new Set(history.map((row) => row.createdAt));
  const missing = manifest.filter((entry) => !seen.has(entry.folderMillis));
  if (missing.length > 0) {
    throw new Error(`Pending migrations remain: ${missing.map((entry) => entry.tag).join(", ")}`);
  }
}