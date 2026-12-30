import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const dataDir = path.join(process.cwd(), "data");
export const dbPath = path.join(dataDir, "app.db");
export const migrationsFolder = path.join(process.cwd(), "drizzle");

export function openSqlite() {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, "files"), { recursive: true });

  const sqlite = new Database(dbPath);
  // WAL lets the app read while a sync writes. Foreign keys keep
  // expenses, vendors, and documents from pointing at missing rows.
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return sqlite;
}

export function createDb(sqlite: Database.Database) {
  return drizzle({ client: sqlite, schema });
}

export type AppDatabase = ReturnType<typeof createDb>;
