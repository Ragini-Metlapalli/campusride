export const LANDING_PATH = "/";
export const SIGN_IN_PATH = "/sign-in";
export const SIGN_UP_PATH = "/sign-up";

/** The only pages that signed-out users can see. */
export const PUBLIC_PATHS = [LANDING_PATH, SIGN_IN_PATH, SIGN_UP_PATH];

/** The only parts of the API that work without being signed in. */
export const PUBLIC_API_PATHS = ["/api/auth/sign-in/email", "/api/auth/sign-up/email", "/api/auth/sign-out"];

/** Shown in place of any other page while the database cannot be reached. */
export const UNAVAILABLE_PATH = "/unavailable";

export const SEARCH_PATH = "/search";
export const NEW_GROUP_PATH = "/groups/new";
export const TRIPS_PATH = "/trips";
export const PROFILE_PATH = "/profile";
export const NOTIFICATIONS_PATH = "/notifications";

export function groupPath(id: string) {
  return `/groups/${id}`;
}

/** Asks before someone gives up their seat. */
export const leavePath = (id: string) => `${groupPath(id)}/leave`;
/** Asks before someone gives up their ride for this one. */
export const switchPath = (id: string) => `${groupPath(id)}/switch`;
/** For the organiser: asks before cancelling, lets them choose whom to remove, and is the form for changes. */
export const cancelPath = (id: string) => `${groupPath(id)}/cancel`;
export const removePath = (id: string) => `${groupPath(id)}/remove`;
export const bookingPath = (id: string) => `${groupPath(id)}/booking`;
export const changePath = (id: string) => `${groupPath(id)}/change`;

/** Where people arrive after signing in. */
export const HOME_PATH = SEARCH_PATH;

/** The address of the sign-in or sign-up page that leads on to the page someone wanted. */
export function withNext(path: typeof SIGN_IN_PATH | typeof SIGN_UP_PATH, wantedPath: string): string {
  return `${path}?${new URLSearchParams({ next: wantedPath })}`;
}

/**
 * The page to open after signing in. "next" comes from the address bar, so anyone can
 * put a link to another site in it. Everything that leads away from here is ignored.
 */
export function pathAfterSignIn(next: unknown): string {
  const here = "http://campusride.invalid";
  if (typeof next !== "string" || !next.startsWith("/") || !URL.canParse(next, here)) return HOME_PATH;

  // Judge the address as the browser will read it. "/.//example.com" looks harmless, but is tidied
  // up to "//example.com", and two slashes at the start lead to another site.
  const { origin, pathname, search, hash } = new URL(next, here);
  return origin === here && !pathname.startsWith("//") ? pathname + search + hash : HOME_PATH;
}
