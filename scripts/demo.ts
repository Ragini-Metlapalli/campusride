import "./load-env";
import { env } from "@/env";
import { db } from "@/server/db";
import { reasonOf } from "@/server/reason-of";
import { demoAccounts } from "./demo-accounts";
import { markAsDemo, resetDemoData } from "./demo-data";

async function run(command: string | undefined): Promise<string> {
  const { hostname, pathname } = new URL(env.DATABASE_URL);
  const database = `the database "${pathname.slice(1)}" on ${hostname}`;

  switch (command) {
    case "mark":
      await markAsDemo();
      return `Marked ${database} as a demo.`;
    case "reset":
      await resetDemoData();
      return [
        `Reset ${database}. You can sign in as:`,
        ...demoAccounts.map(({ name, email }) => `  ${email}  (${name})`),
      ].join("\n");
    default:
      throw new Error('Say what to do: "mark" or "reset".');
  }
}

try {
  console.log(await run(process.argv[2]));
} catch (error) {
  // A failed query would print all its values, such as the passwords in their stored form.
  console.error(reasonOf(error));
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
