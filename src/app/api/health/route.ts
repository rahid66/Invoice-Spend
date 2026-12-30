import {
  dbPath,
  listCategories,
  listTableNames,
  pingDatabase,
} from "@/lib/db";

export function GET() {
  const databaseReady = pingDatabase();

  return Response.json({
    ok: databaseReady,
    bind: "127.0.0.1",
    database: dbPath,
    tables: databaseReady ? listTableNames() : [],
    categories: databaseReady
      ? listCategories().map((category) => category.name)
      : [],
  });
}
