import { z } from "zod";
import { settings } from "@/settings";

const { maxNameLength, maxEmailLength, minPasswordLength, maxPasswordLength } = settings.signUp;
const invalidName = "Please use only letters, numbers, spaces, and . , ' - in your name.";
const invalidEmail = "Please enter a valid email address.";

/** What a student can choose for a new account. Anything else that is sent along is dropped. */
export const signUpInput = z.object(
  {
    name: z
      .string("Please enter your name.")
      .trim()
      .min(1, "Please enter your name.")
      .max(maxNameLength, `Please use a name with up to ${maxNameLength} characters.`)
      // Other students see this name. It must not contain characters that reverse the text around
      // them, invisible characters (\p{DI} in Unicode), or piles of accents that cover the page.
      // \u200c and \u200d are invisible too, but names in some languages need them.
      .regex(/^(?:(?!\p{DI})[\p{L}\p{M}\p{N} .,'’()-]|\u200c|\u200d)*$/u, invalidName)
      .regex(/[\p{L}\p{N}]/u, "Please enter your name.")
      .refine((name) => !/(?:\p{M}|\u200c|\u200d){5}/u.test(name), invalidName),
    email: z.string(invalidEmail).max(maxEmailLength, invalidEmail).pipe(z.email(invalidEmail)),
    password: z
      .string("Please enter a password.")
      .min(minPasswordLength, `Please use a password with at least ${minPasswordLength} characters.`)
      .max(maxPasswordLength, `Please use a password with up to ${maxPasswordLength} characters.`),
  },
  "Please enter your name, email, and password.",
);
