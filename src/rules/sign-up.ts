import { z } from "zod";
import { settings } from "@/settings";
import { hasLetters, isReadable } from "./text";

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
      .regex(/^[\p{L}\p{M}\p{N} .,'’()\u200c\u200d-]*$/u, invalidName)
      .refine(isReadable, invalidName)
      .refine(hasLetters, "Please enter your name."),
    email: z.string(invalidEmail).max(maxEmailLength, invalidEmail).pipe(z.email(invalidEmail)),
    password: z
      .string("Please enter a password.")
      .min(minPasswordLength, `Please use a password with at least ${minPasswordLength} characters.`)
      .max(maxPasswordLength, `Please use a password with up to ${maxPasswordLength} characters.`),
  },
  "Please enter your name, email, and password.",
);
