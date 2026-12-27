import { getIP } from "better-auth/api";
import { searchText } from "@/rules/place-search";
import { byCampus } from "@/rules/places";
import { formatDuration, minute } from "@/rules/time";
import { refuse, userRoute } from "@/server/api-route";
import { countAttempt } from "@/server/attempts";
import { auth } from "@/server/auth";
import { searchPlaces } from "@/server/place-search";
import { settings } from "@/settings";

const { perStudentPerMinute, perStudentPerDay, perAddressPerMinute, perAddressPerDay } = settings.placeSearch;

/** Suggests places for the text that someone has typed. */
export const GET = userRoute(async (request, user) => {
  const text = searchText.safeParse(new URL(request.url).searchParams.get("text"));
  if (!text.success) return refuse(400, text.error.issues[0]!.message);

  // The student first, so that someone who is over the limit does not use up the searches of
  // everyone else on the same network.
  const address = getIP(request, auth.options) ?? "unknown address";
  const retryAfter =
    (await countSearch(user.id, perStudentPerMinute, perStudentPerDay)) ??
    (await countSearch(address, perAddressPerMinute, perAddressPerDay));
  if (retryAfter !== null) {
    // Rounded up, so that nobody tries again too early.
    const time = formatDuration(Math.ceil(retryAfter / 60) * minute);
    return refuse(429, `Too many searches right now. Try again in ${time}, or set the pin on the map.`);
  }

  const found = await searchPlaces(text.data);
  if (!found) return refuse(503, "Search isn’t working right now, but you can still set the pin on the map.");
  const { places, isByCampus } = found;
  return Response.json({ places, message: isByCampus ? byCampus : undefined }, { headers: { "cache-control": "private, max-age=300" } });
});

/** Counts the search. If there have been too many, it returns the seconds until the next one is possible. */
async function countSearch(who: string, perMinute: number, perDay: number) {
  const { retryAfter } = await countAttempt(`${who}|places`, [
    { window: 60, max: perMinute },
    { window: 24 * 60 * 60, max: perDay },
  ]);
  return retryAfter;
}
