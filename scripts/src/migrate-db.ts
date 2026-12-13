import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "@workspace/db";
import {
  assessBaseline,
  assertMigrationHistoryComplete,
  baselineObjects,
  laterSchemaMarkers,
  laterSchemaComplete,
  schemaMarkersComplete,
  REQUIRED_LATER_ENUM_LABELS,
  loadMigrationManifest,
  assertMigrationHistoryValid,
  type MigrationCatalog,
  type MigrationHistoryRow,
} from "./migration-reconciliation";

const migrationsFolder = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "lib",
  "db",
  "migrations",
);

const manifest = loadMigrationManifest(migrationsFolder);
const baseline = manifest[0];
if (!baseline) throw new Error("Migration journal has no baseline entry");

async function inspectCatalog(): Promise<MigrationCatalog> {
  const expected = baselineObjects(baseline);
  const later = laterSchemaMarkers(manifest);
  const enumNames = [...new Set([...expected.enumLabels.keys(), ...later.types])];
  const tableNames = [...new Set([...expected.tableNames, ...later.tables])];
  const [enumResult, tableResult, historyTableResult] = await Promise.all([
    pool.query<{ typname: string; enumlabel: string }>(
      `SELECT t.typname, e.enumlabel
       FROM pg_type t
       JOIN pg_enum e ON e.enumtypid = t.oid
       WHERE t.typnamespace = 'public'::regnamespace
         AND t.typname = ANY($1::text[])
       ORDER BY t.typname, e.enumsortorder`,
      [enumNames],
    ),
    pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [tableNames],
    ),
    pool.query<{ name: string | null }>(`SELECT to_regclass('drizzle.__drizzle_migrations')::text AS name`),
  ]);

  let history: MigrationHistoryRow[] = [];
  if (historyTableResult.rows[0]?.name) {
    const historyResult = await pool.query<{ hash: string; created_at: string | number }>(
      `SELECT hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY created_at ASC`,
    );
    history = historyResult.rows.map((row) => ({ hash: row.hash, createdAt: Number(row.created_at) }));
  }
  return {
    enumLabels: enumResult.rows.reduce((labels, row) => {
      const values = labels.get(row.typname) ?? [];
      values.push(row.enumlabel);
      labels.set(row.typname, values);
      return labels;
    }, new Map<string, string[]>()),
    tableNames: new Set(tableResult.rows.map((row) => row.table_name)),
    history,
  };
}

async function recordBaseline(): Promise<void> {
  await recordMigrationHistory([baseline]);
}

async function recordMigrationHistory(entries: typeof manifest): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('open-finance-build-lab:migration-bootstrap', 0))`);
    await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await client.query(`CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )`);
    for (const entry of entries) {
      await client.query(
        `INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at")
         SELECT $1, $2
         WHERE NOT EXISTS (
           SELECT 1 FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = $2
         )`,
        [entry.hash, entry.folderMillis],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function inspectLaterSchema(): Promise<{
  expected: ReturnType<typeof laterSchemaMarkers>;
  present: ReturnType<typeof laterSchemaMarkers>;
  notificationLabels: Set<string>;
}> {
  const expected = laterSchemaMarkers(manifest);
  const [tables, types, columns, constraints, indexes, triggers, functions, notificationType] = await Promise.all([
    pool.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [[...expected.tables]],
    ),
    pool.query<{ name: string }>(
      `SELECT typname AS name FROM pg_type
       WHERE typnamespace = 'public'::regnamespace AND typname = ANY($1::text[])`,
      [[...expected.types]],
    ),
    pool.query<{ table_name: string; column_name: string }>(
      `SELECT c.table_name, c.column_name
       FROM information_schema.columns c
       JOIN unnest($1::text[], $2::text[]) AS required(table_name, column_name)
         ON required.table_name = c.table_name AND required.column_name = c.column_name
       WHERE c.table_schema = 'public'`,
      [
        [...expected.columns].map((value) => value.split(".")[0]),
        [...expected.columns].map((value) => value.split(".")[1]),
      ],
    ),
    pool.query<{ name: string }>(
      `SELECT conname AS name FROM pg_constraint WHERE conname = ANY($1::text[])`,
      [[...expected.constraints]],
    ),
    pool.query<{ name: string }>(
      `SELECT c.relname AS name FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = ANY($1::text[])`,
      [[...expected.indexes]],
    ),
    pool.query<{ name: string }>(
      `SELECT tgname AS name FROM pg_trigger
       WHERE NOT tgisinternal AND tgname = ANY($1::text[])`,
      [[...expected.triggers]],
    ),
    pool.query<{ name: string }>(
      `SELECT p.proname AS name FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = ANY($1::text[])`,
      [[...expected.functions]],
    ),
    pool.query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
       WHERE t.typnamespace = 'public'::regnamespace AND t.typname = 'notification_type'
       ORDER BY e.enumsortorder`,
    ),
  ]);
  return {
    expected,
    present: {
      tables: new Set(tables.rows.map((row) => row.name)),
      types: new Set(types.rows.map((row) => row.name)),
      columns: new Set(columns.rows.map((row) => `${row.table_name}.${row.column_name}`)),
      constraints: new Set(constraints.rows.map((row) => row.name)),
      indexes: new Set(indexes.rows.map((row) => row.name)),
      triggers: new Set(triggers.rows.map((row) => row.name)),
      functions: new Set(functions.rows.map((row) => row.name)),
    },
    notificationLabels: new Set(notificationType.rows.map((row) => row.enumlabel)),
  };
}

function missingSchemaMarkers(
  expected: ReturnType<typeof laterSchemaMarkers>,
  present: ReturnType<typeof laterSchemaMarkers>,
  notificationLabels: Set<string>,
): string[] {
  const keys: Array<keyof ReturnType<typeof laterSchemaMarkers>> = [
    "tables",
    "types",
    "columns",
    "constraints",
    "indexes",
    "triggers",
    "functions",
  ];
  return keys.flatMap((key) =>
    [...expected[key]]
      .filter((name) => !present[key].has(name))
      .map((name) => `${key}:${name}`),
  ).concat(
    REQUIRED_LATER_ENUM_LABELS
      .filter((label) => !notificationLabels.has(label))
      .map((label) => `notification_type:${label}`),
  );
}

async function verifyDatabase(): Promise<void> {
  const catalog = await inspectCatalog();
  assertMigrationHistoryComplete(catalog.history, manifest);
  const later = await inspectLaterSchema();
  if (!laterSchemaComplete(later.expected, later.present, later.notificationLabels)) {
    throw new Error(`Later migration schema verification failed; missing ${missingSchemaMarkers(later.expected, later.present, later.notificationLabels).join(", ")}`);
  }
  const expected = baselineObjects(baseline);
  for (const [name, labels] of expected.enumLabels) {
    const actual = catalog.enumLabels.get(name);
    if (!actual || actual.join("\u0000") !== labels.join("\u0000")) {
      throw new Error(`Schema enum verification failed for ${name}`);
    }
  }
  if ([...expected.tableNames].some((name) => !catalog.tableNames.has(name))) {
    throw new Error("Schema table verification failed for the baseline objects");
  }

  const [brandValues, notificationType, triggers] = await Promise.all([
    pool.query<{ value: string }>(`SELECT DISTINCT brand_mode::text AS value FROM "event_configs"`),
    pool.query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
       WHERE t.typnamespace = 'public'::regnamespace AND t.typname = 'notification_type'
       ORDER BY e.enumsortorder`,
    ),
    pool.query<{ trigger_name: string }>(
      `SELECT trigger_name
       FROM information_schema.triggers
       WHERE trigger_schema = 'public'
         AND trigger_name IN ('events_availability_consistency_trigger', 'event_configs_availability_consistency_trigger')`,
    ),
  ]);
  const allowedBrandValues = expected.enumLabels.get("brand_mode") ?? [];
  if (brandValues.rows.some((row) => !allowedBrandValues.includes(row.value))) {
    throw new Error("Existing event_configs.brand_mode values do not match the committed enum");
  }
  const notificationLabels = notificationType.rows.map((row) => row.enumlabel);
  for (const required of ["SCHEDULE_UPDATED", "ANNOUNCEMENT_PUBLISHED"]) {
    if (!notificationLabels.includes(required)) {
      throw new Error(`notification_type is missing ${required}`);
    }
  }
  const triggerNames = new Set(triggers.rows.map((row) => row.trigger_name));
  for (const required of ["events_availability_consistency_trigger", "event_configs_availability_consistency_trigger"]) {
    if (!triggerNames.has(required)) throw new Error(`Missing event availability trigger: ${required}`);
  }
}

try {
  if (!process.argv.includes("--verify-only")) {
    const catalog = await inspectCatalog();
    const assessment = assessBaseline(catalog, baseline);
    assertMigrationHistoryValid(catalog.history, manifest);
    if (assessment !== "clean") {
      const later = await inspectLaterSchema();
      const laterPresentCount = Object.values(later.present).reduce((count, names) => count + names.size, 0);
      const laterExpectedCount = Object.values(later.expected).reduce((count, names) => count + names.size, 0);
      const laterComplete = laterSchemaComplete(later.expected, later.present, later.notificationLabels);
      const laterLabelsPresent = REQUIRED_LATER_ENUM_LABELS.some((label) => later.notificationLabels.has(label));
      if (laterPresentCount > 0 && (!laterComplete || laterPresentCount !== laterExpectedCount)) {
        const historyTimestamps = catalog.history.map((row) => row.createdAt);
        const historyIsManifestPrefix = historyTimestamps.length > 0
          && historyTimestamps.length <= manifest.length
          && historyTimestamps.every(
            (createdAt, index) => manifest[index]?.folderMillis === createdAt,
          );
        const appliedManifest = historyIsManifestPrefix
          ? manifest.slice(0, historyTimestamps.length)
          : [baseline];
        const appliedLater = laterSchemaMarkers(appliedManifest);
        const schemaMatchesRecordedHistory = historyIsManifestPrefix
          && schemaMarkersComplete(appliedLater, later.present);
        if (!schemaMatchesRecordedHistory) {
          throw new Error(`Database contains a partial later migration schema; missing ${missingSchemaMarkers(later.expected, later.present, later.notificationLabels).join(", ")}`);
        }
      }
      if (laterComplete && laterPresentCount === laterExpectedCount && laterExpectedCount > 0) {
        await recordMigrationHistory(manifest);
        console.info("Recorded the complete pre-existing schema in Drizzle history without changing schema objects.");
      } else if (assessment === "reconcile" && !laterLabelsPresent) {
        await recordBaseline();
        console.info("Recorded the compatible pre-existing baseline in Drizzle history without changing schema objects.");
      }
    }
    await migrate(db, { migrationsFolder });
  }
  await verifyDatabase();
  console.info(`Database migrations applied and verified from ${migrationsFolder}.`);
} finally {
  await pool.end();
}