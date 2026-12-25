import { readDemoPasswords } from "@/env";
import { demoAccounts } from "../../scripts/demo-accounts";

/** A dummy account with its password, by first name, for example person("Priya"). */
export function person(firstName: string) {
  const account = demoAccounts.find(({ name }) => name.startsWith(`${firstName} `));
  if (!account) throw new Error(`There is no dummy account for ${firstName}.`);
  return { ...account, password: readDemoPasswords()[account.role] };
}

export type Person = ReturnType<typeof person>;

/** Where the browser keeps the session of someone who has already signed in. */
export function savedSession(firstName: string) {
  return `test-results/sessions/${firstName}.json`;
}
