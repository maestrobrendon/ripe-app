"use client";

import { useState, type InputHTMLAttributes } from "react";
import { cx, Input } from "./kit";

/** The kit's Input for passwords, with an eye to show what was typed. */
export function PasswordInput({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <Input {...rest} type={visible ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={cx("pr-12", className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={rest.id}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-carbon/55 hover:text-carbon focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-carbon"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2.2 10S5 4.8 10 4.8 17.8 10 17.8 10 15 15.2 10 15.2 2.2 10 2.2 10Z" />
          <circle cx="10" cy="10" r="2.4" />
          {visible && <path d="m3.5 3.5 13 13" />}
        </svg>
      </button>
    </span>
  );
}
