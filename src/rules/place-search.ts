import { z } from "zod";
import { settings } from "@/settings";
import { commonPlaceOf, howFar, wordsIn } from "./common-places";
import { distanceKm, formatDistance, isAt, isMoved, type Place, type Point } from "./places";

/** A place to choose from. The address tells apart places that have the same name. */
export type Suggestion = Place & { address: string };

const { minLetters } = settings.placeSearch;
const tooShort = `Type at least ${minLetters} letters.`;

/** Typed text that is worth a search. The place field starts searching when it fits, and the server checks it again. */
export const searchText = z
  .string(tooShort)
  .trim()
  .max(settings.text.maxPlaceName, "That’s too long. Try just the name of the place.")
  // The vowel signs of Indian scripts (\p{M}) count as letters, too. Otherwise, a short name such as
  // "ಊಟಿ", which is Ooty, would never be long enough.
  .refine((text) => (text.match(/[\p{L}\p{M}\p{N}]/gu)?.length ?? 0) >= minLetters, tooShort);

/**
 * What the place search knows about a point on the map. "landmark" has a name of its own, such as a gate or a shop.
 * "address" is the road and the area. Each of them can be empty.
 */
export type Spot = { landmark: string; road: string; address: string };

/** The place that a pin was moved away from. "isKnown" means that people know it by its name, and not only as an address. */
export type Origin = { place: Place; isKnown: boolean };

/** Where a pin was moved away from if the place was not chosen on this page, for example when a ride is edited. */
export function originOf(place: Place): Origin {
  const common = commonPlaceOf(place);
  // With a comma, it is most likely the road and the area where a pin was dropped before.
  return common ? { place: common, isKnown: true } : { place, isKnown: !place.name.includes(",") && !howFar.test(place.name) };
}

/**
 * What a place is called after its pin was moved, so that the name and the pin always fit together (REQ-3). As long as
 * the pin is at a known place, the name stays, because people know the airport and not the road next to it. A landmark
 * at the new spot stands in front of it, such as "Terminal 2, …". Everywhere else, it is called like the road there.
 * Until somebody knows what is there, the name says how far away it is, such as "5 km from …", which is always true.
 * Empty if there is no name to start from.
 */
export function nameAfterMove({ place, isKnown }: Origin, pin: Point, spot: Spot | null) {
  const km = distanceKm(place, pin);
  if (!isMoved(km)) return place.name;

  const fits = (name: string) => name.length <= settings.text.maxPlaceName;
  if (isKnown && isAt(place, pin)) {
    // One letter says nothing, for example of a platform.
    const detail = [spot?.landmark, spot?.road].find((name) => name && name.length > 1 && !saysTheSame(name, place.name));
    const name = `${detail}, ${place.name}`;
    return detail && fits(name) ? name : place.name;
  }
  const distance = `${formatDistance(km)} from ${place.name}`;
  return spot?.address || (!howFar.test(place.name) && fits(distance) ? distance : "");
}

/** Next to a place, there is often the same one again under another name, such as "Mysore Junction" at "Mysuru Junction". */
function saysTheSame(name: string, placeName: string) {
  const known = wordsIn(placeName);
  return wordsIn(name).some((word) => word.length > 3 && known.includes(word));
}
