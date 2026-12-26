/**
 * Whether something appeared so short a time ago that nobody can have read it yet. Whoever presses it then
 * meant what was in its place before. "appearedAt" is a moment of performance.now().
 */
export const isTooSoon = (appearedAt: number) => performance.now() - appearedAt < 500;
