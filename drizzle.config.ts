import { defineConfig } from "drizzle-kit";

// Only for "npm run db:generate", which writes migrations. scripts/migrate.ts applies them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
});
