import assert from "node:assert/strict";
import { test } from "node:test";

import { getTableName, is } from "drizzle-orm";
import { PgTable, getTableConfig, type PgColumn } from "drizzle-orm/pg-core";

import { deleteAccountSchema } from "../../../packages/shared/src/schemas/me.ts";
import * as schema from "../lib/db/schema.ts";
import { USER_COLUMN_RULES } from "../lib/gdpr/plan.ts";

const key = (column: PgColumn) => `${getTableName(column.table)}.${column.name}`;

/** Every `table.column` with a foreign key to users.id, read from schema.ts. */
function userForeignKeys(): string[] {
  const found: string[] = [];
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    for (const fk of config.foreignKeys) {
      const ref = fk.reference();
      if (ref.foreignTable !== schema.users) continue;
      for (const column of ref.columns) found.push(`${config.name}.${column.name}`);
    }
  }
  return found.sort();
}

test("gdpr: every column that references users has an export and a cleanup rule", () => {
  const fks = userForeignKeys();
  assert.ok(fks.length >= 20, `expected the full schema, found ${fks.length} user columns`);
  assert.deepEqual(USER_COLUMN_RULES.map((r) => key(r.column)).sort(), fks);
});

test("gdpr: export sections are distinct, so no table is silently merged into another", () => {
  const sections = USER_COLUMN_RULES.flatMap((r) => (typeof r.export === "string" ? [r.export] : []));
  assert.equal(new Set(sections).size, sections.length);
});

test("gdpr: only nullable columns are detached, so a detach can never fail on NOT NULL", () => {
  for (const rule of USER_COLUMN_RULES) {
    if (rule.cleanup === "detach" || rule.cleanup === "release") {
      assert.equal(rule.column.notNull, false, `${key(rule.column)} is NOT NULL`);
    }
  }
});

test("gdpr: NOT NULL organiser column is retired, never deleted (a delete would drop other people's events)", () => {
  const organizer = USER_COLUMN_RULES.find((r) => r.column === schema.events.organizerId);
  assert.equal(organizer?.cleanup, "retire");
  const deletesEvents = USER_COLUMN_RULES.some((r) => r.cleanup === "delete" && r.column.table === schema.events);
  assert.equal(deletesEvents, false);
});

test("gdpr: chat messages stay as „изтрит участник“, the user's own content goes", () => {
  const rule = (column: PgColumn) => USER_COLUMN_RULES.find((r) => r.column === column)?.cleanup;
  assert.equal(rule(schema.eventMessages.senderId), "detach");
  assert.equal(rule(schema.chronicles.authorId), "delete");
  assert.equal(rule(schema.wisdom.authorId), "delete");
  assert.equal(rule(schema.wisdom.quotedUserId), "delete");
  assert.equal(rule(schema.eventAttendees.userId), "delete");
});

test("gdpr: delete needs the exact confirmation word", () => {
  assert.equal(deleteAccountSchema.safeParse({ confirm: "ИЗТРИЙ" }).success, true);
  assert.equal(deleteAccountSchema.safeParse({ confirm: "изтрий" }).success, false);
  assert.equal(deleteAccountSchema.safeParse({}).success, false);
  assert.equal(deleteAccountSchema.safeParse(undefined).success, false);
});
