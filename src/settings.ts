/**
 * Every limit from the "Limits" table in docs/PRODUCT_REQUIREMENTS.md.
 * The rest of the app reads the values from here, so each one is changed in one place.
 */

const search = {
  distanceKm: 2,
  hours: 8,
  closeMatchHours: 3,
  /** When results are ordered, 1 km counts as much as this many minutes. */
  minutesPerKm: 15,
} as const;

export const settings = {
  search,

  /** Always twice the search values. DEC-4 explains why. */
  sameJourney: {
    distanceKm: 2 * search.distanceKm,
    hours: 2 * search.hours,
  },

  campus: {
    name: "IIIT Bangalore",
    latitude: 12.8443,
    longitude: 77.6633,
    areaKm: 2,
  },

  group: {
    /** People, including the organiser but not the driver. */
    minSeats: 2,
    maxSeats: 6,
    closesHoursBeforeDeparture: 1,
    furthestDepartureMonths: 6,
    furthestPlaceKm: 500,
    minFareRupees: 1,
    maxFareRupees: 50_000,
    contactHoursAfterDeparture: 24,
  },

  text: {
    maxPlaceName: 100,
    maxNote: 500,
  },

  signIn: {
    daysSinceLastVisit: 7,
    /** From one network address, successful ones included. */
    attemptsPerMinute: 20,
  },

  signUp: {
    maxNameLength: 50,
    maxEmailLength: 254,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  placeSearch: {
    minLetters: 3,
    perStudentPerMinute: 30,
    perStudentPerDay: 200,
  },
} as const;
