import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../../", import.meta.url));
const load = (relative) => import(pathToFileURL(root + "/" + relative).href);
const models = await load("MoneyMate-be/src/models/index.ts");
const { getTableConfig } = await load(
  "MoneyMate-be/node_modules/drizzle-orm/pg-core/index.js",
);
const manifest = JSON.parse(
  fs.readFileSync(new URL("./current/manifest.json", import.meta.url), "utf8"),
);
const snapshot = JSON.parse(
  fs.readFileSync(
    root + "/MoneyMate-be/drizzle/meta/" + manifest.snapshot,
    "utf8",
  ),
);
let count = 0,
  columns = 0,
  foreignKeys = 0;
for (const model of Object.values(models)) {
  const config = getTableConfig(model),
    table = snapshot.tables["public." + config.name];
  assert.ok(table, config.name);
  assert.deepEqual(
    config.columns.map((column) => column.name).sort(),
    Object.keys(table.columns).sort(),
    config.name,
  );
  for (const column of config.columns) {
    assert.equal(
      column.getSQLType(),
      table.columns[column.name].type,
      config.name + "." + column.name + " type",
    );
    assert.equal(
      column.notNull,
      table.columns[column.name].notNull,
      config.name + "." + column.name + " nullability",
    );
  }
  assert.equal(
    config.foreignKeys.length,
    Object.keys(table.foreignKeys).length,
    config.name + " FK count",
  );
  const references = config.foreignKeys
    .map((fk) => {
      const ref = fk.reference();
      return JSON.stringify([
        ref.columns.map((c) => c.name),
        getTableConfig(ref.foreignTable).name,
        ref.foreignColumns.map((c) => c.name),
        fk.onDelete,
        fk.onUpdate,
      ]);
    })
    .sort();
  const expected = Object.values(table.foreignKeys)
    .map((fk) =>
      JSON.stringify([
        fk.columnsFrom,
        fk.tableTo,
        fk.columnsTo,
        fk.onDelete,
        fk.onUpdate,
      ]),
    )
    .sort();
  assert.deepEqual(references, expected, config.name + " FK targets/actions");
  assert.equal(
    config.indexes.length,
    Object.keys(table.indexes).length,
    config.name + " indexes",
  );
  count++;
  columns += config.columns.length;
  foreignKeys += config.foreignKeys.length;
}
assert.equal(count, Object.keys(snapshot.tables).length);
assert.equal(count, manifest.tables);
assert.equal(columns, manifest.columns);
assert.equal(foreignKeys, manifest.foreignKeys);
console.log(
  "Verified " +
    count +
    " models, " +
    columns +
    " columns/types/nullability, " +
    foreignKeys +
    " FK targets/actions and index counts against " +
    manifest.snapshot +
    ".",
);
