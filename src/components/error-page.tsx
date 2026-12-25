"use client";

import { buttonStyles } from "./button-styles";
import { PageMessage } from "./page-message";

export function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <PageMessage
      title="Something went wrong"
      action={
        <button type="button" onClick={() => retry()} className={buttonStyles.primary}>
          Try again
        </button>
      }
    >
      This page didn’t load, and the problem is on our side. Please try again in a minute.
    </PageMessage>
  );
}
