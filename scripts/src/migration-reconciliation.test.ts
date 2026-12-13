import assert from "node:assert/strict";
import test from "node:test";
import {
  assessBaseline,
  assertMigrationHistoryComplete,
  baselineObjects,
  laterSchemaMarkers,
  laterSchemaComplete,
  REQUIRED_LATER_ENUM_LABELS,
  schemaMarkersComplete,
  type MigrationCatalog,
  type MigrationManifestEntry,
} from "./migration-reconciliation.ts";

const baseline: MigrationManifestEntry = {
  tag: "0000_baseline",
  folderMillis: 100,
  hash: "baseline-hash",
  sql: `CREATE TYPE "public"."brand_mode" AS ENUM('independent', 'official');
CREATE TYPE "public"."event_state" AS ENUM('DRAFT');
CREATE TABLE "events" ("id" text);
CREATE TABLE "event_configs" ("event_id" text);`,
};

const fullCatalog = (history: MigrationCatalog["history"] = []): MigrationCatalog => ({
  enumLabels: new Map([
    ["brand_mode", ["independent", "official"]],
    ["event_state", ["DRAFT"]],
  ]),
  tableNames: new Set(["events", "event_configs"]),
  history,
});

test("baseline object extraction is derived from the committed SQL", () => {
  const objects = baselineObjects(baseline);
  assert.deepEqual(objects.enumLabels.get("brand_mode"), ["independent", "official"]);
  assert.deepEqual([...objects.tableNames], ["events", "event_configs"]);
});

test("later schema markers cover the non-baseline migration effects", () => {
  const markers = laterSchemaMarkers([
    baseline,
    {
      tag: "0001_next",
      folderMillis: 200,
      hash: "next-hash",
      sql: `ALTER TABLE "event_configs" ADD COLUMN "branding" jsonb;
CREATE TYPE "notification_type" AS ENUM('A');
CREATE TABLE "notifications" ("id" text);
CREATE UNIQUE INDEX "notifications_idx" ON "notifications" ("id");
CREATE CONSTRAINT TRIGGER availability_trigger ON events DEFERRABLE;
CREATE OR REPLACE FUNCTION validate_event_availability() RETURNS trigger;`,
    },
  ]);
  assert.deepEqual([...markers.columns], ["event_configs.branding"]);
  assert.deepEqual([...markers.types], ["notification_type"]);
  assert.deepEqual([...markers.tables], ["notifications"]);
  assert.deepEqual([...markers.indexes], ["notifications_idx"]);
  assert.deepEqual([...markers.triggers], ["availability_trigger"]);
  assert.deepEqual([...markers.functions], ["validate_event_availability"]);
  assert.equal(schemaMarkersComplete(markers, markers), true);
  const partial = { ...markers, indexes: new Set<string>() };
  assert.equal(schemaMarkersComplete(markers, partial), false);
  assert.equal(laterSchemaComplete(markers, markers, new Set(REQUIRED_LATER_ENUM_LABELS)), true);
  assert.equal(laterSchemaComplete(markers, markers, new Set()), false);
});

test("clean databases use the normal forward-only migration path", () => {
  assert.equal(assessBaseline({ enumLabels: new Map(), tableNames: new Set(), history: [] }, baseline), "clean");
});

test("a compatible provisioned baseline is reconciled without rewriting schema objects", () => {
  assert.equal(assessBaseline(fullCatalog(), baseline), "reconcile");
});

test("an already tracked baseline is left alone", () => {
  assert.equal(assessBaseline(fullCatalog([{ hash: baseline.hash, createdAt: baseline.folderMillis }]), baseline), "tracked");
});

test("incompatible enum labels fail explicitly", () => {
  const catalog = fullCatalog();
  catalog.enumLabels.set("brand_mode", ["independent", "official", "legacy"]);
  assert.throws(() => assessBaseline(catalog, baseline), /Incompatible brand_mode enum/);
});

test("partial provisioning fails explicitly", () => {
  const catalog = fullCatalog();
  catalog.tableNames.delete("event_configs");
  assert.throws(() => assessBaseline(catalog, baseline), /partial baseline schema/);
});

test("history checks reject checksum drift and accept complete history", () => {
  const later = { tag: "0001_next", folderMillis: 200, hash: "next-hash", sql: "" };
  assert.doesNotThrow(() => assertMigrationHistoryComplete(
    [{ hash: baseline.hash, createdAt: 100 }, { hash: later.hash, createdAt: 200 }],
    [baseline, later],
  ));
  assert.throws(() => assertMigrationHistoryComplete(
    [{ hash: "wrong-hash", createdAt: 100 }, { hash: later.hash, createdAt: 200 }],
    [baseline, later],
  ), /checksum mismatch/);
  assert.throws(() => assertMigrationHistoryComplete(
    [{ hash: baseline.hash, createdAt: 100 }],
    [baseline, later],
  ), /Pending migrations/);
});