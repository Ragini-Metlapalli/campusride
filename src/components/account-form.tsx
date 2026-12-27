"use client";

import { useState, type SubmitEvent } from "react";
import { serverProblem } from "@/messages";
import { settings } from "@/settings";
import { buttonStyles } from "./button-styles";
import { Field } from "./field";
import { send } from "./send";
import { useIsReady } from "./use-is-ready";

const kinds = {
  "sign-in": { address: "/api/auth/sign-in/email", button: "Sign in", busyButton: "Signing in…" },
  "sign-up": { address: "/api/auth/sign-up/email", button: "Sign up", busyButton: "Signing up…" },
};
type Kind = keyof typeof kinds;

/** The form for signing in and for signing up. Both lead on to "nextPath". */
export function AccountForm({ kind, nextPath }: { kind: Kind; nextPath: string }) {
  const [problem, setProblem] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const { button, busyButton } = kinds[kind];
  const isReady = useIsReady();

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    const form = new FormData(event.currentTarget);
    setIsBusy(true);
    setProblem("");

    const newProblem = await sendAccount(kind, form);
    if (newProblem) {
      setProblem(newProblem);
      setIsBusy(false);
      return;
    }
    // A full page load, so that nothing from before signing in is reused.
    window.location.assign(nextPath);
  }

  return (
    <form method="post" onSubmit={submit} className="mt-8 grid gap-5">
      {kind === "sign-up" && (
        <Field required label="Name" name="name" autoComplete="name" maxLength={settings.signUp.maxNameLength} />
      )}
      <Field
        required
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        hint={kind === "sign-up" ? "Any email works. We never send mail." : undefined}
      />
      {kind === "sign-in" ? (
        <Field required label="Password" name="password" type="password" autoComplete="current-password" />
      ) : (
        <Field
          required
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={settings.signUp.minPasswordLength}
          hint={`At least ${settings.signUp.minPasswordLength} characters. Please don’t reuse a real password.`}
        />
      )}
      <div role="alert" className="font-medium text-danger empty:hidden">
        {problem}
      </div>
      <button type="submit" disabled={!isReady} aria-disabled={isBusy} className={buttonStyles.primary}>
        {isBusy ? busyButton : button}
      </button>
    </form>
  );
}

/** Returns what went wrong, in words for the user, or nothing if it worked. */
async function sendAccount(kind: Kind, form: FormData): Promise<string | undefined> {
  const { ok, status, headers, answer } = await send(kinds[kind].address, Object.fromEntries(form));
  if (ok) return undefined;

  switch (status) {
    case 0:
      return answer.message;
    case 400:
    case 401:
    case 409:
      // For signing in, deliberately the same for a wrong address and a wrong password.
      return kind === "sign-in" ? "Incorrect email or password. Please try again." : answer.message;
    case 429: {
      const seconds = Number(headers.get("x-retry-after") ?? 60);
      return `Too many attempts. Please try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`;
    }
    default:
      return serverProblem;
  }
}
