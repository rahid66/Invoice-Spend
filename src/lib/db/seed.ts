import { sql } from "drizzle-orm";
import type { AppDatabase } from "./connection";
import { categories, usersSettings } from "./schema";

// Starter categories. You can rename or add more later.
export const starterCategories = [
  { name: "Software", slug: "software" },
  { name: "Cloud", slug: "cloud" },
  { name: "Utilities", slug: "utilities" },
  { name: "Hardware", slug: "hardware" },
  { name: "Office", slug: "office" },
  { name: "Travel", slug: "travel" },
  { name: "Meals", slug: "meals" },
  { name: "Professional services", slug: "professional-services" },
  { name: "Marketing", slug: "marketing" },
  { name: "Other", slug: "other" },
] as const;

export function seedDatabase(db: AppDatabase) {
  db.insert(usersSettings)
    .values({
      id: 1,
      displayCurrency: "INR",
      showConvertedTotals: false,
    })
    .onConflictDoNothing()
    .run();

  for (const category of starterCategories) {
    db.insert(categories)
      .values({
        name: category.name,
        slug: category.slug,
        isSystem: true,
      })
      .onConflictDoNothing()
      .run();
  }
}

export function countCategories(db: AppDatabase) {
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(categories)
    .get();
  return row?.count ?? 0;
}
