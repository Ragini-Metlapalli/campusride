/** The error that caused all the others. A failed query wraps the one from the database. */
export function firstCause(error: unknown) {
  let first = error;
  while (first instanceof Error && first.cause) first = first.cause;
  return (first ?? {}) as { code?: string; message?: string };
}

/**
 * The innermost reason for an error, in one line for the log. A failed query carries all its
 * values with it, such as a session token or an email address, and those must not be logged.
 */
export function reasonOf(error: unknown): string {
  const { code, message } = firstCause(error);
  return [code, message].filter(Boolean).join(": ") || "unknown reason";
}

/**
 * For functions that read data for a page. Next.js writes whatever a page throws to the log, and a
 * failed query would take its values there, such as who is travelling and when. So only the reason
 * is passed on.
 */
export async function withoutValues<Result>(read: () => Promise<Result>) {
  try {
    return await read();
  } catch (error) {
    throw new Error(reasonOf(error));
  }
}
