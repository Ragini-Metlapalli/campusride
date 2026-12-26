"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { inShort } from "@/messages";
import { buttonStyles } from "./button-styles";
import { isTooSoon } from "./is-too-soon";
import { send } from "./send";
import { showAll } from "./show-all";
import { useIsReady } from "./use-is-ready";

/** Why a button did not do what it should. */
type Problem = {
  message: string;
  /** The address of the button, to tell it from the others. */
  address: string;
  /** Whether the server said so. Otherwise, the press or the answer to it got lost. */
  isAnswer: boolean;
  /** Whether the server asks something with it. Pressing the button again then means yes. */
  isQuestion: boolean;
};

const ActionsContext = createContext<{
  isRow: boolean;
  /** Whether a press is meant for what was in this place a moment ago. */
  isEarly: () => boolean;
  /** From now on, for a moment, every press is early. */
  startWaiting: () => void;
  problem?: Problem;
  setProblem: Dispatch<SetStateAction<Problem | undefined>>;
} | null>(null);

function useActions() {
  const actions = use(ActionsContext);
  if (!actions) throw new Error("This needs <Actions> around it.");
  return actions;
}

/**
 * A part of the page with buttons. They share one place where they say what went wrong, "ActionMessage".
 * In a list, every row is such a part.
 */
export function Actions({
  isRow = false,
  waits = isRow,
  children,
}: {
  isRow?: boolean;
  /** Whether the buttons do not react at first, because someone may still be pressing what was there before. */
  waits?: boolean;
  children: ReactNode;
}) {
  const [problem, setProblem] = useState<Problem>();

  // A row, for example, can appear just where someone is about to press something else, with an update or after a link. Only
  // on a page that has been loaded from the server, that cannot happen. "Layout", so that it counts from the
  // moment when the row is there.
  const [isLate] = useState(useIsReady());
  const appearedAt = useRef(-Infinity);
  useLayoutEffect(() => {
    if (waits && isLate) appearedAt.current = performance.now();
  }, [waits, isLate]);

  const isEarly = () => isTooSoon(appearedAt.current);
  const startWaiting = () => void (appearedAt.current = performance.now());
  return <ActionsContext value={{ isRow, isEarly, startWaiting, problem, setProblem }}>{children}</ActionsContext>;
}

/**
 * Where the buttons in the same "Actions" say what went wrong. An answer of the server takes
 * the place of the children. A row has one line for both, so that nothing moves when it comes or goes. If the server said
 * no to a row, the line stays as it is, because the row itself says a moment later how things stand.
 */
export function ActionMessage({ children }: { children?: ReactNode }) {
  const { isRow, problem } = useActions();
  const message = problem && (isRow ? inShort[problem.message] : problem.message);
  // A row only has room for one of them, and an answer of the server replaces what stood here before. But that a press got
  // lost must not hide, for example, that the details have changed since then.
  const isAlone = message && (isRow || problem.isAnswer);
  return (
    <>
      {/* A screen reader only reads out what appears in an element that was there before. */}
      <span role="alert" className="font-medium text-danger empty:hidden">
        {message && <span ref={isRow ? undefined : showAll}>{message}</span>}
      </span>
      {!isAlone && children}
    </>
  );
}

/**
 * A button that does something on the server, such as joining a group. Whatever the answer is, the page
 * then shows how things stand now, or "leadsTo" is opened. This part stays on the page even when the button is not offered any
 * more. Otherwise, nobody would learn what an answer says that arrives after that.
 */
export function ActionButton({
  address,
  isOffered = true,
  isPossible = true,
  isChoice = false,
  style = buttonStyles.primary,
  body,
  leadsTo,
  whileBusy,
  children,
}: {
  address: string;
  /** What to send along, for example what the page has said about the consequences. */
  body?: object;
  isOffered?: boolean;
  /** Whether it can be pressed at the moment. Otherwise, it only keeps its place. */
  isPossible?: boolean;
  /** Whether "body" is what the user has just chosen. Then it can be pressed at once. */
  isChoice?: boolean;
  style?: string;
  /** Where to go once it has worked. Otherwise, or if the answer is no, the page stays. */
  leadsTo?: string;
  /** What the button says until the answer is there, for example "Joining…". */
  whileBusy: string;
  children: ReactNode;
}) {
  const { isEarly, startWaiting, setProblem } = useActions();
  const [isSending, setIsSending] = useState(false);
  const [isLoading, startLoading] = useTransition();
  const part = useRef<HTMLSpanElement>(null);
  const wasPressed = useRef(false);
  /** What the last answer asked about. Pressing the button again means yes to that. */
  const agreed = useRef<object>(undefined);
  const isReady = useIsReady();
  const router = useRouter();

  const isBusy = isSending || isLoading;
  const says = JSON.stringify(body);
  const said = useRef(says);
  // The page has something else to say now, which nobody can have read yet, unless they have chosen it themselves. It also
  // makes the last question old.
  useLayoutEffect(() => {
    if (said.current === says) return;
    said.current = says;
    agreed.current = undefined;
    if (!isChoice) startWaiting();
  });
  const canBePressed = isOffered && isPossible;
  /** The same as of the last update, for when an answer arrives. */
  const canStillBePressed = useRef(canBePressed);

  // Sending is not part of the transition. Otherwise no link on the site would work until the answer is there.
  async function act() {
    if (isBusy || isEarly()) return;
    wasPressed.current = true;
    setProblem(undefined);
    setIsSending(true);
    const { ok, status, answer } = await send(address, { ...body, ...agreed.current });
    // Whoever has gone to another page in the meantime sees there how things stand.
    if (!part.current) return;
    setIsSending(false);
    agreed.current = answer.agree && { ...agreed.current, ...answer.agree };
    const isAnswer = status > 0 && status < 500;
    // When something got lost, the page may have updated itself by now, and show that it worked after all.
    if (!ok && ((isAnswer && !answer.agree) || canStillBePressed.current)) {
      setProblem({ message: answer.message, address, isAnswer, isQuestion: answer.agree !== undefined });
    }
    // After a no, a question stays as it was asked, with the reason below it. If the server asks again, the page
    // has to show what has changed.
    if (!isAnswer || (leadsTo && !ok && !answer.agree)) return;
    startLoading(() => {
      // "replace", so that Back does not lead to a question that has been answered. The old page stays until the
      // new one is there.
      if (leadsTo && ok) router.replace(leadsTo);
      router.refresh();
    });
  }

  useEffect(() => {
    canStillBePressed.current = canBePressed;

    // "This ride just filled up", for example, is over when the button can be pressed again. "Try again" and a question are
    // over when it cannot. Anything else stays until the next press, because it may still be unread.
    setProblem((problem) => {
      const isOver = problem?.address === address && (canBePressed || !problem.isAnswer || problem.isQuestion);
      return isOver ? undefined : problem;
    });

    // When the button has done its work, the keyboard goes on from the part of the page around it.
    if (canBePressed || !wasPressed.current) return;
    wasPressed.current = false;
    const { activeElement } = document;
    if (activeElement !== document.body && !part.current!.contains(activeElement)) return;
    part.current!.closest<HTMLElement>("[tabindex='-1']")?.focus({ preventScroll: true });
  }, [canBePressed, address, setProblem]);

  return (
    <span ref={part} className="contents">
      {isOffered && (
        <button
          type="button"
          onClick={act}
          disabled={!isReady || !isPossible}
          aria-disabled={isBusy}
          className={`${style} ${isPossible ? "" : "cursor-default!"}`}
        >
          {isBusy ? whileBusy : children}
        </button>
      )}
    </span>
  );
}
