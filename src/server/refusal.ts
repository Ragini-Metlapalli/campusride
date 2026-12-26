/**
 * Thrown when an action cannot go ahead, such as joining a group that is full. The message is for the
 * user, and "more" holds anything else that the page needs. Everything the action has done so far is
 * undone, and apiRoute turns it into the answer.
 */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly more: object = {},
  ) {
    super(message);
  }
}
