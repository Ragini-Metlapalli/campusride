import "./load-env";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/server/db";

// Brings the tables up to date. Running it again changes nothing.
await migrate(db, { migrationsFolder: "drizzle" });
await db.$client.end();
console.log("The tables are up to date.");
