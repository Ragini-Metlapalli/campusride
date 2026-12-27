import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { like, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { GET as placesRoute } from "@/app/api/places/route";
import { GET as spotRoute } from "@/app/api/places/spot/route";
import { env } from "@/env";
import { findCommonPlaces } from "@/rules/common-places";
import { placeInput } from "@/rules/places";
import { db } from "@/server/db";
import { attempts } from "@/server/db/schema";
import { settings } from "@/settings";
import { person } from "../steps/people";
import { cookieFrom, newAddress, request, sendSignIn } from "./requests";

const { perStudentPerMinute, perStudentPerDay, perAddressPerMinute, perAddressPerDay } = settings.placeSearch;
const [minute, day] = [60, 24 * 60 * 60];

/** Stands in for the real place search, which the tests never ask. */
const provider = vi.fn<typeof fetch>();
const log = vi.spyOn(console, "error");

const signIn = async (firstName: string) => cookieFrom(await sendSignIn(person(firstName)));
let priya: string;
beforeAll(async () => {
  priya = await signIn("Priya");
});

beforeEach(async () => {
  vi.stubGlobal("fetch", provider);
  provider.mockReset().mockImplementation(async () => answerWith(station));
  log.mockReset();
  await db.delete(attempts);
});
afterEach(() => vi.unstubAllGlobals());

/** One place, the way Geoapify describes it. */
const station = {
  name: "Mysuru Junction",
  lat: 12.3163,
  lon: 76.6455,
  street: "JLB Road",
  suburb: "Medar Block",
  city: "Mysuru",
  state: "Karnataka",
  place_id: "51d0420246",
};

const answerWith = (...results: object[]) => Response.json({ results, query: { text: "mysuru" } });
/** How the service was asked: "search", "autocomplete", or "named", which is the second one only for places with a name. */
function kindOf(address: unknown) {
  const { pathname, searchParams } = new URL(String(address));
  return searchParams.has("type") ? "named" : pathname.split("/").at(-1);
}

function search(text: string | undefined, { cookie = priya, address = newAddress() } = {}) {
  const query = text === undefined ? "" : `?${new URLSearchParams({ text })}`;
  return placesRoute(request(`/api/places${query}`, { headers: { cookie, "x-forwarded-for": address } }));
}

/** Asks what is at a point, the way the form does it after someone has moved the pin. */
const askSpot = (at: string, { cookie = priya, address = newAddress() } = {}) =>
  spotRoute(request(`/api/places/spot?${new URLSearchParams({ at })}`, { headers: { cookie, "x-forwarded-for": address } }));

/** The status of an answer, and what it says. */
const outcome = async (response: Response) => [response.status, (await response.json()).message];
const placesIn = async (response: Response) => (await response.json()).places;

/** Lets time pass for the searches that have been counted so far. */
const wait = (seconds: number) =>
  db.update(attempts).set({ at: sql`${attempts.at} - make_interval(secs => ${seconds})` });

test("a search returns names with addresses and positions, and nothing else", async () => {
  const response = await search("  mysuru junction ");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, max-age=300");
  expect(await response.json()).toEqual({
    places: [
      { name: "Mysuru Junction", address: "JLB Road, Mysuru, Karnataka", latitude: 12.3163, longitude: 76.6455 },
    ],
  });

  expect(provider.mock.calls.map(([address]) => kindOf(address))).toEqual(["search", "autocomplete", "named"]);
  expect(new URL(String(provider.mock.calls[2]![0])).searchParams.get("type")).toBe("amenity");
  for (const [address] of provider.mock.calls) {
    const asked = new URL(String(address));
    // With only ten answers, the airport was not among those for "airport".
    expect(asked.searchParams.get("limit")).toBe("20");
    expect(asked.searchParams.get("bias")).toBe("proximity:77.6633,12.8443");
    expect(asked.origin).toBe("https://api.geoapify.com");
    expect(asked.searchParams.get("text")).toBe("mysuru junction");
    expect(asked.searchParams.get("filter")).toBe("circle:77.6633,12.8443,500000");
  }
});

test("an important place comes before others that are nearer or only start with the same word", async () => {
  const bengaluru = { city: "Bengaluru", state: "Karnataka" };
  const depot = { ...bengaluru, name: "Airport Metro Depot", lat: 13.1938, lon: 77.6627 };
  const quarters = { ...bengaluru, name: "Airport Quarters", lat: 12.9583, lon: 77.6421, rank: { importance: 0.05 } };
  const airport = { ...bengaluru, name: "Kempegowda International Airport", lat: 13.1989, lon: 77.7068, rank: { importance: 0.51 } };
  provider.mockImplementation(async (address) =>
    kindOf(address) === "search" ? answerWith(quarters, airport) : answerWith(depot, quarters),
  );
  expect((await placesIn(await search("airport"))).map(({ name }: { name: string }) => name)).toEqual([
    "Kempegowda International Airport",
    "Airport Quarters",
    "Airport Metro Depot",
  ]);
});

test("a word that the service takes for a suburb far away also finds the station of that name", async () => {
  const suburb = { name: "Majestic Colony", lat: 13.0417, lon: 80.1756, city: "Chennai" };
  const station = { name: "Nadaprabhu Kempegowda Station, Majestic", lat: 12.9757, lon: 77.5728, city: "Bengaluru" };
  provider.mockImplementation(async (address) => (kindOf(address) === "named" ? answerWith(station) : answerWith(suburb)));
  expect((await placesIn(await search("majestic"))).map(({ name }: { name: string }) => name)).toEqual([station.name, suburb.name]);
});

test("a place right by campus is left out, and if there is nothing else, the answer says why", async () => {
  const byCampus = { name: "Electronic City", lat: 12.8452, lon: 77.6602, city: "Bengaluru" };
  provider.mockImplementation(async () => answerWith(byCampus));
  expect(await (await search("electronic city")).json()).toEqual({
    places: [],
    message: "That’s right by campus. Choose a place more than 2 km away.",
  });
  provider.mockImplementation(async () => answerWith(byCampus, station));
  const both = await (await search("electronic city")).json();
  expect(both).toEqual({ places: [expect.objectContaining({ name: "Mysuru Junction" })] });
  provider.mockImplementation(async () => answerWith());
  expect(await (await search("electronic city")).json()).toEqual({ places: [] });
});

test.each(["search", "autocomplete", "named"])("when only %s answers, its places are shown, and the log says what failed", async (kind) => {
  provider.mockImplementation(async (address) => (kindOf(address) === kind ? answerWith(station) : new Response("", { status: 401 })));
  expect(await placesIn(await search("mysuru"))).toMatchObject([{ name: "Mysuru Junction" }]);
  expect(log.mock.calls).toEqual(Array(2).fill(["A question to the place search failed: Geoapify answered with 401."]));
});

test("nobody waits long for a slow question when another one is answered already", async () => {
  provider.mockImplementation(async (address, init) =>
    kindOf(address) === "search" ? answerWith(station) : new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason))),
  );
  const start = Date.now();
  expect(await placesIn(await search("mysuru"))).toMatchObject([{ name: "Mysuru Junction" }]);
  expect(Date.now() - start).toBeLessThan(3_500);
});

test("signed out, nobody can search", async () => {
  expect(await outcome(await search("mysuru", { cookie: "" }))).toEqual([401, "You’re signed out. Please sign in and try again."]);
  expect(provider).not.toHaveBeenCalled();
});

test.each([
  [undefined, "Type at least 3 letters."],
  ["", "Type at least 3 letters."],
  ["my", "Type at least 3 letters."],
  ["   my   ", "Type at least 3 letters."],
  ["m . y", "Type at least 3 letters."],
  ["......", "Type at least 3 letters."],
  ["m".repeat(101), "That’s too long. Try just the name of the place."],
])("%j is not searched for, and does not count", async (text, message) => {
  expect(await outcome(await search(text))).toEqual([400, message]);
  expect(provider).not.toHaveBeenCalled();
  expect(await db.$count(attempts)).toBe(0);
});

// "ಹಂಪಿ" is Hampi. Its two vowel signs count, too.
test.each(["ಮೈಸೂರು", "மதுரை", "ಹಂಪಿ", "sbc", "m".repeat(100)])("%s is searched for", async (text) => {
  expect((await search(text)).status).toBe(200);
});

test("places that could not be chosen are left out, and so is the same thing twice", async () => {
  provider.mockImplementation(async () =>
    answerWith(
      { ...station, name: "Electronic City", lat: 12.8436, lon: 77.6687 },
      { ...station, name: "Mumbai Central", lat: 18.9696, lon: 72.8193 },
      { ...station, name: "", address_line1: "" },
      { ...station, name: "★ ★" },
      station,
      // The same station again, 300 m away, and one with the same name in another town.
      { ...station, lat: 12.319 },
      { ...station, lat: 12.5244, lon: 76.8958, street: undefined, suburb: null, city: "Mandya" },
      // An address without a name, a street, and a town. None of them repeats its own name.
      { ...station, name: undefined, address_line1: "12 JLB Road" },
      { ...station, name: "JLB Road" },
      { name: "Mysuru", lat: 12.3052, lon: 76.6554, city: "Mysuru", state: "Karnataka" },
    ),
  );
  expect((await placesIn(await search("mysuru"))).map(({ name, address }: Record<string, string>) => `${name}: ${address}`)).toEqual([
    // The nearest first.
    "Mysuru Junction: Mandya, Karnataka",
    "Mysuru: Karnataka",
    "Mysuru Junction: JLB Road, Mysuru, Karnataka",
    "12 JLB Road: JLB Road, Mysuru, Karnataka",
    "JLB Road: Medar Block, Mysuru, Karnataka",
  ]);
});

test("there are never more than five suggestions", async () => {
  const ten = Array.from({ length: 10 }, (_, index) => ({ ...station, name: `Station ${index}` }));
  provider.mockImplementation(async () => answerWith(...ten));
  expect(await placesIn(await search("station"))).toHaveLength(5);
});

test.each([
  ["Mysuru\u202e noitcnuJ", "Mysuru noitcnuJ"],
  ["\u200bMy\u00adsuru\ufeff Junc\ufe0ftion\u2066", "Mysuru Junction"],
  ["Mysuru\n\tJunction\u00a0\u2028 East\u0000", "Mysuru Junction East"],
  ["ಮೈಸೂರು ಜಂಕ್ಷನ್", "ಮೈಸೂರು ಜಂಕ್ಷನ್"],
  ["ශ්\u200dරී Junction", "ශ්\u200dරී Junction"],
  ["M".repeat(150), "M".repeat(100)],
  // The hundredth character is half of an emoji.
  [`${"M".repeat(99)}🚉 Junction`, "M".repeat(99)],
])("the name %j is tidied up, so that it can always be saved", async (name, tidied) => {
  provider.mockImplementation(async () => answerWith({ ...station, name }));
  const [place] = await placesIn(await search("mysuru"));
  expect(place.name).toBe(tidied);
  expect(placeInput.safeParse(place).success).toBe(true);
});

test("a student can search 30 times a minute, and the message says when to try again", async () => {
  for (let count = 1; count <= perStudentPerMinute; count++) {
    // Each time from another network address, which does not help.
    expect((await search("mysuru")).status, `search ${count}`).toBe(200);
  }
  await wait(20);
  const [status, message] = await outcome(await search("mysuru"));
  expect(status).toBe(429);
  expect(message).toMatch(/^Too many searches right now\. Try again in 1 minute, or set the pin on the map\.$/);
  expect(provider).toHaveBeenCalledTimes(3 * perStudentPerMinute);

  // Somebody else is not affected.
  expect((await search("mysuru", { cookie: await signIn("Rohan") })).status).toBe(200);

  await wait(40);
  expect((await search("mysuru")).status).toBe(200);
});

const tomorrow = expect.stringMatching(/^Too many searches right now\. Try again in 23 hours \d+ minutes, or set the pin on the map\.$/);

test("a student can search 200 times a day", async () => {
  for (let count = 1; count <= perStudentPerDay; count++) {
    if (count % perStudentPerMinute === 0) await wait(minute);
    expect((await search("mysuru")).status, `search ${count}`).toBe(200);
  }
  await wait(minute);
  expect(await outcome(await search("mysuru"))).toEqual([429, tomorrow]);

  await wait(day - 20 * minute);
  const [, message] = await outcome(await search("mysuru"));
  expect(message).toMatch(/Try again in 1\d minutes,/);
  await wait(20 * minute);
  expect((await search("mysuru")).status).toBe(200);
});

test("ISSUE-19: many accounts behind one network address share a limit", async () => {
  const address = newAddress();
  const names = ["Priya", "Rohan", "Ananya", "Arjun"];
  const cookies = await Promise.all(names.map(signIn));
  await db.delete(attempts);

  for (let count = 0; count < perAddressPerMinute; count++) {
    const cookie = cookies[count % cookies.length];
    expect((await search("mysuru", { cookie, address })).status, `search ${count + 1}`).toBe(200);
  }
  // Each of them is still below their own limit.
  for (const cookie of cookies) expect((await search("mysuru", { cookie, address })).status).toBe(429);
  expect(provider).toHaveBeenCalledTimes(3 * perAddressPerMinute);

  expect((await search("mysuru", { cookie: cookies[0] })).status).toBe(200);
});

test("ISSUE-19: one network address can search 700 times a day", async () => {
  const address = newAddress();
  await search("mysuru", { address });
  const [first] = await db.select().from(attempts).where(like(attempts.key, `${address}%`));
  await db.insert(attempts).values(Array.from({ length: perAddressPerDay - 2 }, () => ({ key: first!.key })));
  await wait(minute);

  expect((await search("mysuru", { address })).status).toBe(200);
  expect(await outcome(await search("mysuru", { address }))).toEqual([429, tomorrow]);
});

test("a student over the limit does not use up the searches of everyone on the same network", async () => {
  const address = newAddress();
  for (let count = 1; count <= perStudentPerMinute + 10; count++) await search("mysuru", { address });
  expect(await db.$count(attempts, like(attempts.key, `${address}%`))).toBe(perStudentPerMinute);
});

test("ten searches at the same moment cannot get past the limit", async () => {
  for (let count = 1; count <= perStudentPerMinute - 4; count++) await search("mysuru");
  const responses = await Promise.all(Array.from({ length: 10 }, () => search("mysuru")));
  expect(responses.filter(({ ok }) => ok)).toHaveLength(4);
  expect(responses.filter(({ status }) => status === 429)).toHaveLength(6);
});

const unavailable = [503, "Search isn’t working right now, but you can still set the pin on the map."];

test.each<[string, () => Promise<Response>]>([
  ["refuses the key", async () => Response.json({ message: `Invalid apiKey ${env.GEOAPIFY_API_KEY}` }, { status: 401 })],
  ["has had enough for today", async () => new Response("Too many requests", { status: 429 })],
  ["has a problem", async () => new Response("<h1>Bad gateway</h1>", { status: 502 })],
  ["cannot be reached", async () => Promise.reject(new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND") }))],
  ["repeats the address with the key", async () => Promise.reject(new Error(`No answer from ${provider.mock.calls[0]![0]}`))],
  ["answers with a page", async () => new Response(`<h1>${env.GEOAPIFY_API_KEY}</h1>`)],
  ["answers with nothing", async () => new Response("")],
  ["answers with something else", async () => Response.json({ features: [] })],
  ["answers with a list of nonsense", async () => answerWith({ ...station, lat: "12.3" })],
])("TEST-15: when the service %s, the answer says what to do, and nobody sees the key", async (_, reply) => {
  provider.mockImplementation(reply);
  const response = await search("mysuru");
  expect(response.headers.get("cache-control")).toBeNull();
  expect(await outcome(response)).toEqual(unavailable);

  // One line for each question in the log, for the people who run the site.
  const line = expect.stringMatching(/^A question to the place search failed: [^\n]+$/);
  expect(log.mock.calls).toEqual([[line], [line], [line]]);
  expect(log.mock.calls.join()).not.toContain(env.GEOAPIFY_API_KEY);
});

test("TEST-15: a service that is too slow is given up after four seconds", async () => {
  // Every other request is never answered, and the rest never to the end.
  const slow = createServer((message, response) => {
    if (message.url === "/half") response.write('{"results":');
  }).listen(0);
  const address = `http://localhost:${(slow.address() as AddressInfo).port}`;
  vi.unstubAllGlobals();
  const realFetch = fetch;
  vi.stubGlobal("fetch", provider);
  let count = 0;
  provider.mockImplementation((_, options) => realFetch(address + (count++ % 2 ? "/half" : ""), options));

  const started = performance.now();
  try {
    const responses = await Promise.all([search("mysuru"), search("mysuru")]);
    for (const response of responses) expect(await outcome(response)).toEqual(unavailable);
    expect(performance.now() - started).toBeGreaterThan(3_900);
    expect(performance.now() - started).toBeLessThan(5_000);
  } finally {
    slow.closeAllConnections();
    slow.close();
  }
});

test("every common place can be chosen, and none is there twice", () => {
  // Every place in the list has one of these words.
  const places = [...findCommonPlaces("bengaluru"), ...findCommonPlaces("mysore")];
  expect(places.length).toBeGreaterThanOrEqual(13);
  for (const place of places) expect(placeInput.safeParse(place).error?.issues, place.name).toBeUndefined();

  const names = places.map(({ name }) => name);
  expect(new Set(names).size).toBe(names.length - 1);
});

test.each([
  ["airport", "Kempegowda International Airport"],
  ["blr", "Kempegowda International Airport"],
  ["terminal 2 airport", "Kempegowda International Airport"],
  ["majestic", "KSR Bengaluru Railway Station"],
  ["ksr", "KSR Bengaluru Railway Station"],
  ["city railway station", "KSR Bengaluru Railway Station"],
  ["Majestic bus", "Kempegowda Bus Station"],
  ["yeshwanthpur", "Yesvantpur Junction"],
  ["Yéśvantpur!", "Yesvantpur Junction"],
  ["baiyappanahalli", "SMVT Bengaluru"],
  ["cantt", "Bengaluru Cantonment"],
  ["kr puram", "Krishnarajapuram Railway Station"],
  ["K.R. Puram", "Krishnarajapuram Railway Station"],
  ["whitefield", "Whitefield Railway Station"],
  ["satellite bus stand", "Mysuru Road Satellite Bus Station"],
  ["shanthi nagar", "Shantinagar Bus Station"],
  ["silk", "Silk Board"],
  ["madivala", "Madiwala"],
])("%j finds %s first", (text, name) => {
  expect(findCommonPlaces(text)[0]?.name).toBe(name);
});

test("without any text, the most common places are shown", () => {
  expect(findCommonPlaces("").map(({ name }) => name)).toEqual(findCommonPlaces(" - ").map(({ name }) => name));
  expect(findCommonPlaces("")).toHaveLength(5);
  expect(findCommonPlaces("")[0]!.name).toBe("Kempegowda International Airport");
});

test.each(["hosur", "mysuru junction", "chennai airport", "krishnagiri", "xyz"])(
  "%j is not a common place, so the place search is asked",
  (text) => expect(findCommonPlaces(text)).toEqual([]),
);

test("REQ-3: for a pin that was moved, the server says what is there", async () => {
  provider.mockImplementation(async () => answerWith({ ...station, name: "Rail\u200b Museum  Parking", place_id: "51" }));
  const response = await askSpot("12.3163,76.6446");
  expect(response.headers.get("cache-control")).toBe("private, max-age=300");
  expect(await response.json()).toEqual({
    spot: { landmark: "Rail Museum Parking", road: "JLB Road", address: "JLB Road, Medar Block" },
  });
  // One question, about exactly this point.
  expect(provider).toHaveBeenCalledTimes(1);
  const { pathname, searchParams } = new URL(String(provider.mock.calls[0]![0]));
  expect(pathname).toMatch(/\/reverse$/);
  expect([searchParams.get("lat"), searchParams.get("lon")]).toEqual(["12.3163", "76.6446"]);
});

test.each([
  ["without a road", { street: undefined }, "Medar Block, Mysuru"],
  ["with only a town", { street: undefined, suburb: undefined }, "Mysuru"],
  ["with only a landmark", { street: undefined, suburb: undefined, city: undefined }, "Mysuru Junction"],
  ["if the area is called like the road", { suburb: "JLB Road" }, "JLB Road, Mysuru"],
  ["if it is too long", { street: "R".repeat(80), suburb: "A".repeat(80) }, "R".repeat(80)],
  ["if nobody could read a part of it", { street: `Road${"\u0301".repeat(9)}` }, "Medar Block, Mysuru"],
])("the address of a spot %s", async (_, changes, address) => {
  provider.mockImplementation(async () => answerWith({ ...station, ...changes }));
  expect((await (await askSpot("12.3163,76.6446")).json()).spot.address).toBe(address);
});

test("a spot that nobody knows has no name, and that is not a mistake", async () => {
  provider.mockImplementation(async () => answerWith());
  expect(await (await askSpot("12.3163,76.6446")).json()).toEqual({ spot: null });
  expect(log).not.toHaveBeenCalled();
});

test("when the service is down, the answer says so, and nobody sees the key", async () => {
  provider.mockImplementation(async (address) => {
    throw new Error(`No connection to ${address}`);
  });
  expect(await outcome(await askSpot("12.3163,76.6446"))).toEqual([503, "We couldn’t look up this spot. Give it a name yourself."]);
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls.join()).not.toContain(env.GEOAPIFY_API_KEY);
});

test("signed out, or with a point that does not exist, nothing is looked up, and nothing counts", async () => {
  expect((await askSpot("12.3163,76.6446", { cookie: "" })).status).toBe(401);
  for (const at of ["", "12.3", "12.3,", "abc,def", "91,77", "12,181", "12.3,76.6,1", "1e1,2"]) expect((await askSpot(at)).status, at).toBe(400);
  expect(provider).not.toHaveBeenCalled();
  expect(await db.$count(attempts)).toBe(0);
});

test("ISSUE-19: moving the pin counts as a search, so nobody can use up the searches of everyone with it", async () => {
  for (let count = 1; count <= perStudentPerMinute; count++) {
    expect((await (count % 2 ? askSpot("12.3163,76.6446") : search("mysuru"))).status, `question ${count}`).toBe(200);
  }
  expect((await askSpot("12.3163,76.6446")).status).toBe(429);
  expect((await search("mysuru")).status).toBe(429);
});
