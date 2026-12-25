"use client";

import { useId, useState, useSyncExternalStore, type ComponentProps, type SubmitEvent } from "react";
import { serverProblem } from "@/messages";
import { settings } from "@/settings";
import { buttonStyles } from "./button-styles";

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

  // On a slow phone the form is visible before this code has loaded. Until then the button
  // waits, because pressing it would only reload the page and lose what was typed.
  const isReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setIsBusy(true);
    setProblem("");

    const newProblem = await send(kind, form);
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
        <Field label="Name" name="name" autoComplete="name" maxLength={settings.signUp.maxNameLength} />
      )}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        hint={kind === "sign-up" ? "Any email works. We never send mail." : undefined}
      />
      {kind === "sign-in" ? (
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      ) : (
        <Field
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
      <button type="submit" disabled={!isReady || isBusy} className={buttonStyles.primary}>
        {isBusy ? busyButton : button}
      </button>
    </form>
  );
}

function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  const id = useId();
  const hintId = hint && `${id}-hint`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        {...input}
        id={id}
        aria-describedby={hintId}
        required
        className="min-h-11 rounded-lg border border-field bg-white px-3"
      />
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Returns what went wrong, in words for the visitor, or nothing if it worked. */
async function send(kind: Kind, form: FormData): Promise<string | undefined> {
  const response = await fetch(kinds[kind].address, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(Object.fromEntries(form)),
  }).catch(() => null);

  if (!response) return "We can’t connect right now. Check your internet connection and try again.";
  if (response.ok) return undefined;

  switch (response.status) {
    case 400:
    case 401:
    case 409:
      // For signing in, deliberately the same for a wrong address and a wrong password.
      return kind === "sign-in" ? "Incorrect email or password. Please try again." : (await response.json()).message;
    case 429:
      return `Too many attempts. Please try again in ${response.headers.get("x-retry-after") ?? 60} seconds.`;
    default:
      return serverProblem;
  }
}
