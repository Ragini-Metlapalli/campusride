import { noConnection, serverProblem } from "@/messages";
import type { Leaving } from "@/rules/groups";
import type { Problems } from "@/rules/problems";

type Answer = { message: string; problems?: Problems; yourGroups?: string[]; requestsToWithdraw?: number; id?: string } & {
  /** The answer is a question. Whoever agrees sends this along the next time. */
  agree?: object;
  /** Which groups the student would leave for a new one. The form sends it back if they agree. */
  leaving?: Leaving;
  /** Something in the form cannot change any more. */
  isLocked?: boolean;
};

/** Sends something to our API. If anything goes wrong, "message" says what, in words for the user. */
export async function send(address: string, body: object = {}) {
  const response = await fetch(address, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, status: 0, headers: new Headers(), answer: { message: noConnection } as Answer };

  const answer: Answer = await response.json().catch(() => ({ message: serverProblem }));
  return { ok: response.ok, status: response.status, headers: response.headers, answer };
}
