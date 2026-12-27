import { searchText } from "@/rules/place-search";
import { byCampus } from "@/rules/places";
import { refuse, userRoute } from "@/server/api-route";
import { searchPlaces } from "@/server/place-search";
import { refuseTooMany } from "@/server/search-limit";

/** Suggests places for the text that someone has typed. */
export const GET = userRoute(async (request, user) => {
  const text = searchText.safeParse(new URL(request.url).searchParams.get("text"));
  if (!text.success) return refuse(400, text.error.issues[0]!.message);
  const refusal = await refuseTooMany(request, user);
  if (refusal) return refusal;

  const found = await searchPlaces(text.data);
  if (!found) return refuse(503, "Search isn’t working right now, but you can still set the pin on the map.");
  const { places, isByCampus } = found;
  return Response.json({ places, message: isByCampus ? byCampus : undefined }, { headers: { "cache-control": "private, max-age=300" } });
});
