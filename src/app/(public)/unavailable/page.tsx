"use client";

import { ErrorPage } from "@/components/error-page";

// proxy.ts shows this page under the address that the visitor asked for, so loading that
// address again is all it takes.
export default function UnavailablePage() {
  return <ErrorPage retry={() => window.location.reload()} />;
}
