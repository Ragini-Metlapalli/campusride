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
};
