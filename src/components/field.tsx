import { useId, type ComponentProps } from "react";

export const inputStyle =
  "min-h-11 w-full rounded-lg border border-field bg-white px-3 placeholder:text-muted aria-invalid:border-2 aria-invalid:border-danger";

/** A text field with its label. Below it, a hint, and what is wrong with it, if anything. */
export function Field({
  label,
  hint,
  problem,
  ...input
}: { label: string; hint?: string; problem?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        aria-describedby={problem ? `${id}-problem` : hint && `${id}-hint`}
        aria-invalid={problem ? true : undefined}
        {...input}
        id={id}
        className={inputStyle}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <Problem id={`${id}-problem`}>{problem}</Problem>
    </div>
  );
}

/** What is wrong with a field, right below it. */
export function Problem({ id, children }: { id?: string; children?: string }) {
  return (
    children && (
      <p id={id} className="text-sm font-medium text-danger">
        {children}
      </p>
    )
  );
}
