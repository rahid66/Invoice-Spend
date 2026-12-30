import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import {
  createDb,
  dbPath,
  migrationsFolder,
  openSqlite,
} from "./connection";
import { countCategories, seedDatabase } from "./seed";

export function migrateAndSeed() {
  const sqlite = openSqlite();
  const db = createDb(sqlite);

  try {
    migrate(db, { migrationsFolder });
    seedDatabase(db);
    return {
      dbPath,
      categoryCount: countCategories(db),
    };
  } finally {
    sqlite.close();
  }
}

const invokedPath = process.argv[1] ?? "";
const isDirectRun =
  invokedPath.endsWith("migrate.ts") || invokedPath.endsWith("migrate.js");

if (isDirectRun) {
  const result = migrateAndSeed();
  console.log(`Migrated ${result.dbPath}`);
  console.log(`Seeded categories: ${result.categoryCount}`);
}
