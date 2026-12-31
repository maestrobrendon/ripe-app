"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/**
 * A form's submit button that says it's working and takes one tap. Without
 * it, a slow connection looks like a dead button, people tap again, and the
 * repeats count as extra sign-in attempts.
 */
export function SubmitButton({ children, pendingLabel, className }: { children: ReactNode; pendingLabel: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`${className ?? ""} disabled:cursor-default disabled:opacity-60`}>
      {pending ? pendingLabel : children}
    </button>
  );
}
