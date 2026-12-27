import { getIP } from "better-auth/api";
import { formatDuration, minute } from "@/rules/time";
import { settings } from "@/settings";
import { refuse } from "./api-route";
import { countAttempt } from "./attempts";
import { auth } from "./auth";
import type { User } from "./current-user";

const { perStudentPerMinute, perStudentPerDay, perAddressPerMinute, perAddressPerDay } = settings.placeSearch;

/** Counts a question to the place search. Returns the answer for a student who has asked too many, or nothing. */
export async function refuseTooMany(request: Request, user: User) {
  // The student first, so that someone who is over the limit does not use up the searches of
  // everyone else on the same network.
  const address = getIP(request, auth.options) ?? "unknown address";
  const retryAfter =
    (await countSearch(user.id, perStudentPerMinute, perStudentPerDay)) ??
    (await countSearch(address, perAddressPerMinute, perAddressPerDay));
  if (retryAfter === null) return;

  // Rounded up, so that nobody tries again too early.
  const time = formatDuration(Math.ceil(retryAfter / 60) * minute);
  return refuse(429, `Too many searches right now. Try again in ${time}, or set the pin on the map.`);
}

/** Counts the search. If there have been too many, it returns the seconds until the next one is possible. */
async function countSearch(who: string, perMinute: number, perDay: number) {
  const { retryAfter } = await countAttempt(`${who}|places`, [
    { window: 60, max: perMinute },
    { window: 24 * 60 * 60, max: perDay },
  ]);
  return retryAfter;
}
