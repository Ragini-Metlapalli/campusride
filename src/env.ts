import { z } from "zod";

/**
 * The environment variables this app needs. .env.example explains each of them.
 * They are checked when the app starts, so that a missing one is named at once
 * instead of causing a strange error later.
 */
export const env = check(
  z.object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
    GEOAPIFY_API_KEY: z.string().min(1),
  }),
);

/** Only the demo data script and the tests need these, so the app starts without them. */
export function readDemoPasswords() {
  const passwords = check(
    z.object({
      DEMO_STUDENT_PASSWORD: z.string().min(12),
      DEMO_ADMIN_PASSWORD: z.string().min(12),
    }),
  );
  return { student: passwords.DEMO_STUDENT_PASSWORD, admin: passwords.DEMO_ADMIN_PASSWORD };
}

function check<Schema extends z.ZodType>(schema: Schema): z.infer<Schema> {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    // The message names the variables, but never repeats their values.
    throw new Error(
      `Some environment variables are missing or wrong. Compare .env.local with .env.example.\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
