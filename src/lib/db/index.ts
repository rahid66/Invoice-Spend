import "server-only";

import type Database from "better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import {
  createDb,
  dbPath,
  migrationsFolder,
  openSqlite,
} from "./connection";
import * as schema from "./schema";
import { seedDatabase } from "./seed";

export { dbPath };
export * from "./schema";

// Next.js reloads server modules in development. Reuse one SQLite
// connection so we do not open the same file many times.
const globalForDb = globalThis as unknown as {
  sqlite?: Database.Database;
  schemaReady?: boolean;
};

export const sqlite = globalForDb.sqlite ?? openSqlite();

if (process.env.NODE_ENV !== "production") {
  globalForDb.sqlite = sqlite;
}

export const db = createDb(sqlite);

function ensureSchema() {
  if (globalForDb.schemaReady) {
    return;
  }

  migrate(db, { migrationsFolder });
  seedDatabase(db);
  globalForDb.schemaReady = true;
}

ensureSchema();

export function pingDatabase() {
  const row = sqlite.prepare("select 1 as ok").get() as { ok: number };
  return row.ok === 1;
}

export function listTableNames() {
  const rows = sqlite
    .prepare(
      "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name != '__drizzle_migrations' order by name",
    )
    .all() as { name: string }[];
  return rows.map((row) => row.name);
}

export function listCategories() {
  return db
    .select({
      id: schema.categories.id,
      name: schema.categories.name,
      slug: schema.categories.slug,
    })
    .from(schema.categories)
    .orderBy(schema.categories.name)
    .all();
}
