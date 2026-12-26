import { findCommonPlaces } from "@/rules/common-places";
import { day, fromIndianTime, toIndianTime } from "@/rules/time";
import { campusCentre } from "@/rules/trip-address";
import type { BookingStatus } from "@/rules/groups";
import type { NewGroup } from "@/server/groups";

/**
 * The people are the short names of dummy accounts. The first one is the organiser. Those who are
 * "asking" want to join an approval-based group, and still wait for an answer.
 */
type DemoGroup = NewGroup & { id: string; people: string[]; asking?: string[]; booking?: BookingStatus };

/** Those who take turns with the cabs further ahead. */
const regulars = ["arjun", "vikram", "meera", "karthik", "nikhil", "divya", "sneha", "farhan"];
const daysAhead = 21;

/**
 * The groups that dummy students have already created and joined when the demo starts (REQ-23). All
 * dates count from the moment of the reset, so there are always upcoming trips. Priya, Rohan, and
 * Ananya are in none of the upcoming groups and ask none of them, so that whoever uses their accounts
 * can look for one.
 */
export function demoGroups(now: Date): DemoGroup[] {
  /** A time this many days after today. Tomorrow is 1. */
  const at = (days: number, time: string) => fromIndianTime(toIndianTime(new Date(now.getTime() + days * day)).date, time);

  const airport = commonPlace("Kempegowda International Airport");
  const toAirport = { direction: "from_campus", place: airport, campusPoint: campusCentre } as const;
  const toStation = { ...toAirport, place: commonPlace("KSR Bengaluru Railway Station"), joining: "approval" } as const;
  const busStation = commonPlace("Kempegowda Bus Station");
  /** Outside the main gate, a few hundred metres from the centre of the campus. */
  const mainGate = { latitude: 12.8447, longitude: 77.6602 };

  return [
    // Tomorrow night. A search for 11:45 pm finds all three: the first after midnight, the last under "Other times".
    { id: "demo-airport-after-midnight", people: ["arjun", "meera"], ...toAirport, departsAt: at(2, "00:30"), seats: 4, fare: 1400 },
    { id: "demo-airport-evening", people: ["karthik"], ...toAirport, campusPoint: mainGate, departsAt: at(1, "22:15"), seats: 3, fare: 1200 },
    { id: "demo-airport-early-evening", people: ["divya", "farhan"], ...toAirport, departsAt: at(1, "18:00"), seats: 6, fare: 2100 },
    // The night after that: one group with a single seat left, and another one for whoever is too late.
    { id: "demo-airport-last-seat", people: ["vikram", "sneha", "nikhil"], ...toAirport, departsAt: at(2, "22:30"), seats: 4, fare: 1500 },
    { id: "demo-airport-second-night", people: ["farhan"], ...toAirport, departsAt: at(2, "21:15"), seats: 4, fare: 1400 },
    // Full and booked, so its members see each other's phone numbers, and only have to be on time.
    {
      id: "demo-yesvantpur-full",
      people: ["meera", "farhan", "nikhil", "sneha"],
      ...toAirport,
      place: commonPlace("Yesvantpur Junction"),
      departsAt: at(1, "07:30"),
      seats: 4,
      fare: 900,
      booking: "booked",
    },
    // The evening of the day after tomorrow, to the station and the bus station next to it. The organisers
    // decide who joins. A search for 6 pm finds all three, so that a student can ask them all.
    { id: "demo-station-early", people: ["karthik"], asking: ["arjun"], ...toStation, departsAt: at(2, "17:45"), seats: 4, fare: 700 },
    { id: "demo-majestic", people: ["divya"], ...toStation, place: busStation, departsAt: at(2, "18:00"), seats: 3, fare: 650 },
    { id: "demo-station-late", people: ["farhan"], ...toStation, departsAt: at(2, "18:30"), seats: 4, fare: 750 },
    // Back to campus.
    { id: "demo-back-to-campus", people: ["sneha"], ...toAirport, direction: "to_campus", departsAt: at(4, "14:00"), seats: 4 },
    // A late cab to the airport on every night after that, so that a search still finds one weeks after a reset.
    ...Array.from({ length: daysAhead - 2 }, (_, index) => ({
      id: `demo-airport-night-${index + 3}`,
      people: [regulars[index % regulars.length]!],
      ...toAirport,
      departsAt: at(index + 3, "23:15"),
      seats: 4,
      fare: 1400,
    })),
    // Last week.
    { id: "demo-last-week", people: ["priya", "rohan", "arjun"], ...toAirport, departsAt: at(-7, "05:30"), seats: 4, fare: 1350 },
  ];
}

/** The place that the search field offers under this name, so that the groups and the searches fit together. */
function commonPlace(name: string) {
  const [{ latitude, longitude } = { latitude: NaN, longitude: NaN }] = findCommonPlaces(name);
  return { name, latitude, longitude };
}
