import { pointInput } from "@/rules/places";
import { readPoint } from "@/rules/trip-address";
import { refuse, userRoute } from "@/server/api-route";
import { findSpot } from "@/server/place-search";
import { refuseTooMany } from "@/server/search-limit";

/** Says what is at a point on the map, for a pin that someone has moved. It counts as a search. */
export const GET = userRoute(async (request, user) => {
  const point = pointInput.safeParse(readPoint(new URL(request.url).searchParams.get("at") ?? ""));
  if (!point.success) return refuse(400, point.error.issues[0]!.message);
  const refusal = await refuseTooMany(request, user);
  if (refusal) return refusal;

  const { spot, isDown } = await findSpot(point.data);
  if (isDown) return refuse(503, "We couldn’t look up this spot. Give it a name yourself.");
  return Response.json({ spot }, { headers: { "cache-control": "private, max-age=300" } });
});
