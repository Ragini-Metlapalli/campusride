/**
 * Whether a text from one student can be shown to others. It must not contain line breaks, characters
 * that reverse the text around them, invisible characters (\p{DI} in Unicode), or piles of accents
 * that cover the page. \u200c and \u200d are invisible too, but some languages need them, and phones add
 * \ufe0f to some emojis.
 */
export function isReadable(text: string) {
  return /^(?:(?!\p{DI})[\p{L}\p{M}\p{N}\p{P}\p{S} ]|\u200c|\u200d|\ufe0f)*$/u.test(text) && !/(?:\p{M}|\u200c|\u200d){5}/u.test(text);
}

const listFormat = new Intl.ListFormat("en-IN");

/** For example "Divya Shetty and Farhan Ali". Each name is there once. */
export const listOf = (names: string[]) => listFormat.format(new Set(names));

/** Whether there is anything to read in it at all, apart from dots and spaces. */
export function hasLetters(text: string) {
  return /[\p{L}\p{N}]/u.test(text);
}
