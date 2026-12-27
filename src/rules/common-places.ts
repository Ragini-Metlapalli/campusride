import { settings } from "@/settings";
import type { Suggestion } from "./place-search";
import { isAt, type Place } from "./places";

/** What people add when they type the name of any railway or bus station. */
const railway = "Bengaluru Bangalore Railway Train Station";
const bus = "Bengaluru Bangalore Bus Stand Stop Station";

/**
 * The places students travel to most, the most common ones first. They appear without waiting, also when
 * the place search is down, and under the names that people use, such as "satellite bus stand" (DEC-22).
 *
 * The pins are at the entrances. Their positions were compared in Geoapify and OpenStreetMap, and
 * checked on the map, on 26 December 2026.
 */
const commonPlaces: { place: Suggestion; otherNames: string }[] = [
  {
    // In front of Terminal 1. Terminal 2 is 800 m away.
    place: { name: "Kempegowda International Airport", address: "Devanahalli, Bengaluru", latitude: 13.1996, longitude: 77.7105 },
    otherNames: "Bengaluru Bangalore, BLR, BIAL, KIA, KIAL, Terminal 1, Terminal 2, T1, T2",
  },
  {
    place: { name: "KSR Bengaluru Railway Station", address: "Majestic, Bengaluru", latitude: 12.9781, longitude: 77.5698 },
    otherNames: `${railway}, City, Majestic, SBC, Krantivira Sangolli Rayanna`,
  },
  {
    place: { name: "Kempegowda Bus Station", address: "Majestic, Bengaluru", latitude: 12.9778, longitude: 77.5722 },
    otherNames: `${bus}, Majestic, KSRTC, BMTC, KBS`,
  },
  {
    place: { name: "Yesvantpur Junction", address: "Tumakuru Road, Bengaluru", latitude: 13.0233, longitude: 77.551 },
    otherNames: `${railway}, Yeshwanthpur, Yeshwantpur, Yeshvantpur, Yesvanthpur, Yashwanthpur, Yashwantpur, YPR`,
  },
  {
    place: { name: "SMVT Bengaluru", address: "Baiyappanahalli, Bengaluru", latitude: 12.9998, longitude: 77.6408 },
    otherNames: `${railway}, Sir M. Visvesvaraya Terminal, Visvesvaraiah, Vishweshwaraya, SMVB, Baiyappanahalli, Baiyyappanahalli, Byappanahalli`,
  },
  {
    place: { name: "Bengaluru Cantonment", address: "Vasanth Nagar, Bengaluru", latitude: 12.9936, longitude: 77.598 },
    otherNames: `${railway}, Cantt, BNC`,
  },
  {
    place: { name: "Krishnarajapuram Railway Station", address: "KR Puram, Bengaluru", latitude: 13.0005, longitude: 77.6754 },
    otherNames: `${railway}, KR Puram, Krishnarajapura, KJM`,
  },
  {
    place: { name: "Whitefield Railway Station", address: "Kadugodi, Bengaluru", latitude: 12.9964, longitude: 77.7614 },
    otherNames: `${railway}, Kadugodi, WFD`,
  },
  {
    // Not the most common, but without it, "mysore" would only find the bus station below.
    place: { name: "Mysuru", address: "Karnataka", latitude: 12.3052, longitude: 76.6554 },
    otherNames: "Mysore",
  },
  {
    place: { name: "Mysuru Road Satellite Bus Station", address: "Mysuru Road, Bengaluru", latitude: 12.9533, longitude: 77.5437 },
    otherNames: `${bus}, Mysore Road, KSRTC`,
  },
  {
    place: { name: "Shantinagar Bus Station", address: "Shanti Nagar, Bengaluru", latitude: 12.9545, longitude: 77.5926 },
    otherNames: `${bus}, Shanti Nagar, Shanthi Nagar, Shanthinagar, KSRTC, TTMC`,
  },
  {
    place: { name: "Madiwala", address: "Private buses, Hosur Road, Bengaluru", latitude: 12.9202, longitude: 77.6206 },
    otherNames: `${bus}, Madivala`,
  },
  {
    place: { name: "Silk Board", address: "Private buses, Hosur Road, Bengaluru", latitude: 12.9168, longitude: 77.6236 },
    otherNames: `${bus}, Central Silk Board`,
  },
];

/**
 * The common places in which every typed word is the start of a word, in any order. Without any
 * text, the first few, because the place field shows them as soon as it is opened.
 */
export function findCommonPlaces(text: string): Suggestion[] {
  const typed = wordsIn(text);
  if (typed.length === 0) return commonPlaces.slice(0, settings.placeSearch.maxSuggestions).map(({ place }) => place);

  return commonPlaces
    .filter(({ place, otherNames }) => {
      const words = wordsIn(`${place.name} ${otherNames}`);
      return typed.every((start) => words.some((word) => word.startsWith(start)));
    })
    .map(({ place }) => place);
}

/** The common place with this name, however someone writes it. */
export function commonPlaceCalled(name: string) {
  const words = wordsIn(name).join(" ");
  return commonPlaces.find(({ place }) => wordsIn(place.name).join(" ") === words)?.place;
}

/** How a name starts that only says how far a pin was moved. See nameAfterMove. */
export const howFar = /^[\d.]+ k?m from /;

/**
 * The common place that the name of a saved place comes from. It can have a landmark in front of it, such as
 * "Terminal 2, …", or a distance, such as "5 km from …".
 */
export const commonPlaceOf = ({ name, ...pin }: Place) =>
  commonPlaceCalled(name.replace(howFar, "")) ??
  commonPlaces.find(({ place }) => name.endsWith(`, ${place.name}`) && isAt(place, pin))?.place;

/** Without capitals, accents, and punctuation. */
export function wordsIn(text: string): string[] {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
