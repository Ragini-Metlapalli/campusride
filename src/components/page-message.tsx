import type { ReactNode } from "react";

/**
 * A page, or part of one, that has something to say instead of something to show:
 * an error, an unknown address, or an empty list. It says what happened, and "action"
 * offers what to do next.
 */
export function PageMessage({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 text-balance text-muted">{children}</p>
      {action && <div className="mt-8 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
