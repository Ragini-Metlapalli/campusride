/**
 * Asks something after a short pause, because someone who is typing or moving a pin is not finished yet. Returns what
 * an effect returns to give up: then nothing is asked any more, and "signal" stops a question that is on its way.
 */
export function afterPause(ask: (signal: AbortSignal) => Promise<void>) {
  const request = new AbortController();
  const timer = setTimeout(() => void ask(request.signal), 300);
  return () => {
    clearTimeout(timer);
    request.abort();
  };
}
