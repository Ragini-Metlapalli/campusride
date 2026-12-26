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
  type RefObject,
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
  /** Whether the server said so. Otherwise, the question or its answer got lost. */
  isAnswer: boolean;
};

const ActionsContext = createContext<{
  isRow: boolean;
  appearedAt: RefObject<number>;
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
export function Actions({ isRow = false, children }: { isRow?: boolean; children: ReactNode }) {
  const [problem, setProblem] = useState<Problem>();

  // A row can appear just where someone is about to press something else, with an update or after a link. Only
  // on a page that has been loaded from the server, that cannot happen. "Layout", so that it counts from the
  // moment when the row is there.
  const [isLate] = useState(useIsReady());
  const appearedAt = useRef(-Infinity);
  useLayoutEffect(() => {
    if (isRow && isLate) appearedAt.current = performance.now();
  }, [isRow, isLate]);

  return <ActionsContext value={{ isRow, appearedAt, problem, setProblem }}>{children}</ActionsContext>;
}

/**
 * Where the buttons in the same "Actions" say what went wrong. The children are there as long as there is
 * nothing to say. A row has one line for it, so that nothing moves when it comes or goes. If the server said
 * no to a row, the line stays as it is, because the row itself says a moment later how things stand.
 */
export function ActionMessage({ children }: { children?: ReactNode }) {
  const { isRow, problem } = useActions();
  const message = problem && (isRow ? inShort[problem.message] : problem.message);
  return (
    <>
      {/* A screen reader only reads out what appears in an element that was there before. */}
      <span role="alert" className="font-medium text-danger empty:hidden">
        {message && <span ref={isRow ? undefined : showAll}>{message}</span>}
      </span>
      {!message && children}
    </>
  );
}

/**
 * A button that does something on the server, such as joining a group. Whatever the answer is, the page
 * then shows how things stand now. This part stays on the page even when the button is not offered any
 * more. Otherwise, nobody would learn what an answer says that arrives after that.
 */
export function ActionButton({
  address,
  isOffered = true,
  isPossible = true,
  style = buttonStyles.primary,
  whileBusy,
  children,
}: {
  address: string;
  isOffered?: boolean;
  /** Whether it can be pressed at the moment. Otherwise, it only keeps its place. */
  isPossible?: boolean;
  style?: string;
  /** What the button says until the answer is there, for example "Joining…". */
  whileBusy: string;
  children: ReactNode;
}) {
  const { appearedAt, setProblem } = useActions();
  const [isSending, setIsSending] = useState(false);
  const [isLoading, startLoading] = useTransition();
  const part = useRef<HTMLSpanElement>(null);
  const wasPressed = useRef(false);
  const isReady = useIsReady();
  const router = useRouter();

  const isBusy = isSending || isLoading;
  const canBePressed = isOffered && isPossible;
  /** The same as of the last update, for when an answer arrives. */
  const canStillBePressed = useRef(canBePressed);

  // Sending is not part of the transition. Otherwise no link on the site would work until the answer is there.
  async function act() {
    if (isBusy || isTooSoon(appearedAt.current)) return;
    wasPressed.current = true;
    setProblem(undefined);
    setIsSending(true);
    const { ok, status, answer } = await send(address);
    // Whoever has gone to another page in the meantime sees there how things stand.
    if (!part.current) return;
    setIsSending(false);
    const isAnswer = status > 0 && status < 500;
    // When something got lost, the page may have updated itself by now, and show that it worked after all.
    if (!ok && (isAnswer || canStillBePressed.current)) setProblem({ message: answer.message, address, isAnswer });
    if (isAnswer) startLoading(() => router.refresh());
  }

  useEffect(() => {
    canStillBePressed.current = canBePressed;

    // "This group just filled up", for example, is over when the button can be pressed again. "Try again" is
    // over when it cannot. Anything else stays until the next press, because it may still be unread.
    setProblem((problem) => {
      const isOver = problem?.address === address && (canBePressed || !problem.isAnswer);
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
