/**
 * Every limit from the "Limits" table in docs/PRODUCT_REQUIREMENTS.md.
 * The rest of the app reads the values from here, so each one is changed in one place.
 */

export const settings = {
  /**
   * Two groups are the same journey if they are up to twice this distance and this time apart.
   * DEC-4 explains why, and isSameJourney in src/rules/trips.ts makes sure of it.
   */
  search: {
    distanceKm: 2,
    hours: 8,
    closeMatchHours: 3,
    /** When results are ordered, 1 km counts as much as this many minutes. */
    minutesPerKm: 15,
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
    /** Within 24 hours, by one student, so that nobody can fill the site with nonsense (ISSUE-19). */
    maxNewPerDay: 10,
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
    maxSuggestions: 5,
    perStudentPerMinute: 30,
    perStudentPerDay: 200,
    /**
     * From one network address, so that nobody gets further by creating many accounts. Higher,
     * because everyone on campus can share one address. The free plan answers 3,000 questions a day,
     * and a search asks three, so one address cannot use up all.
     */
    perAddressPerMinute: 100,
    perAddressPerDay: 700,
  },
} as const;
