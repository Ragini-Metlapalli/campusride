import { z } from "zod";
import { settings } from "@/settings";

const { maxNameLength, minPasswordLength } = settings.signUp;
const invalidName = "Please use only letters, numbers, spaces, and . , ' - in your name.";
const invalidEmail = "Please enter a valid email address.";

/** What a visitor can choose for a new account. Anything else that is sent along is dropped. */
export const signUpInput = z.object(
  {
    name: z
      .string("Please enter your name.")
      .trim()
      .min(1, "Please enter your name.")
      .max(maxNameLength, `Please use a name with up to ${maxNameLength} characters.`)
      // Others see this name, so it must not turn around the text next to it, be invisible ("DI"), or
      // pile up accents until they cover the page. Names in all languages still have to work, and some
      // need the two invisible joiners at the end of the first rule.
      .regex(/^(?:(?!\p{DI})[\p{L}\p{M}\p{N} .,'’()-]|\u200c|\u200d)*$/u, invalidName)
      .regex(/[\p{L}\p{N}]/u, "Please enter your name.")
      .refine((name) => !/(?:\p{M}|\u200c|\u200d){5}/u.test(name), invalidName),
    email: z.string(invalidEmail).max(254, invalidEmail).pipe(z.email(invalidEmail)),
    password: z
      .string("Please enter a password.")
      .min(minPasswordLength, `Please use a password with at least ${minPasswordLength} characters.`)
      .max(128, "Please use a password with up to 128 characters."),
  },
  "Please enter your name, email, and password.",
);
