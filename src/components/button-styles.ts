const shared =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-5 font-semibold transition-colors disabled:cursor-wait disabled:opacity-60";

/** One look for buttons and for links that act like buttons. */
export const buttonStyles = {
  primary: `${shared} bg-cab text-ink hover:bg-cab-dark`,
  quiet: `${shared} border border-line bg-white text-ink hover:bg-paper`,
};
