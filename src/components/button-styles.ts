const shared =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-5 font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60";

/**
 * One look for buttons and for links that act like buttons. While a button waits for an answer that can be
 * a no, it is "aria-disabled" and ignores presses. With "disabled", it would lose the focus, and someone who
 * only uses the keyboard would have to find it again to try once more. A search only leads to another page,
 * so its button is simply "disabled".
 */
export const buttonStyles = {
  primary: `${shared} bg-cab text-ink hover:bg-cab-dark`,
  quiet: `${shared} border border-line bg-white text-ink hover:bg-paper`,
  /** For what takes something away from someone, such as leaving. It is only used on a page that explains it. */
  danger: `${shared} bg-danger text-white hover:bg-ink`,
};

/** One look for everything that is chosen by pressing it. The radio button inside is hidden, and the chosen one is yellow. */
export const choiceStyle =
  "cursor-pointer rounded-lg border border-field has-checked:border-ink has-checked:bg-cab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";
