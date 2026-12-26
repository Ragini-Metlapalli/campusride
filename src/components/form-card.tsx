import type { ReactNode } from "react";

export function FormCard({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-line bg-white p-4 sm:p-6">{children}</div>;
}
