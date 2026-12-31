"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { bezier } from "@/lib/motion/tokens";
import { haptic } from "@/lib/haptics";
import { track } from "@/lib/analytics";
import { MENU_GOALS } from "@/lib/menu-types";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { finishQuickQuestions, saveQuickAnswer, type QuickAnswer } from "./actions";

/*
 * What sign-up used to ask, asked later and only if they like: three
 * questions, one tap each, about half a minute after they've started looking
 * around. Every one can be skipped, and closing it is the end of it.
 *
 * It waits its turn: never while something else is open, while they're
 * typing, or on the way to paying.
 */

const AFTER_MS = 30_000;
const STARTED = "basket_questions_from";
const FINISHED = "basket_questions_done";
const QUIET = /^\/(checkout|orders|subscribe|login|forgot-password|reset-password|onboarding)(\/|$)/;

type Question = "goal" | "people" | "area";
type Zone = { slug: string; name: string };

const PEOPLE = [
  { label: "Just me", adults: 1, kids: 0 },
  { label: "Two of us", adults: 2, kids: 0 },
  { label: "A family with kids", adults: 2, kids: 2 },
  { label: "A full house", adults: 5, kids: 2 },
];

const TITLE: Record<Question, string> = {
  goal: "What are you after most?",
  people: "Who's eating?",
  area: "Where are you?",
};

/** When this visit's half minute started, kept across full page loads. */
function startedAt(): number {
  try {
    const kept = Number(sessionStorage.getItem(STARTED));
    if (kept) return kept;
    sessionStorage.setItem(STARTED, String(Date.now()));
  } catch {
    // Private mode: count from this page instead.
  }
  return Date.now();
}

/** Finished on this device, whether or not a slow connection has told the server yet. */
function finishedHere(userId: string): boolean {
  try {
    return localStorage.getItem(FINISHED) === userId;
  } catch {
    return false;
  }
}

function busy(): boolean {
  const el = document.activeElement;
  return document.hidden || Boolean(document.querySelector("[role=dialog]")) || Boolean(el?.matches("input, textarea, select, [contenteditable=true]"));
}

export function QuickQuestions({ userId, goalKnown, areaKnown }: { userId: string; goalKnown: boolean; areaKnown: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  // Settled when it first opens, so an answer never changes the count underneath them.
  const [questions, setQuestions] = useState<Question[]>([]);
  const [at, setAt] = useState(0);
  const question = questions[at];

  useEffect(() => {
    if (open || done || QUIET.test(pathname)) return;
    if (finishedHere(userId)) {
      // They moved on before the server heard: tell it again, and don't ask twice.
      void finishQuickQuestions().catch(() => {});
      return;
    }
    let live = true;
    let t = 0;
    const from = startedAt();
    const show = async () => {
      if (busy()) {
        t = window.setTimeout(show, 3000);
        return;
      }
      const served: Zone[] = areaKnown
        ? []
        : await fetch("/api/zone")
            .then((r) => r.json())
            .then((d: { zones: Zone[] }) => d.zones)
            .catch(() => []);
      if (!live) return;
      setZones(served);
      setQuestions([...(goalKnown ? [] : (["goal"] as const)), "people", ...(served.length ? (["area"] as const) : [])]);
      setOpen(true);
    };
    t = window.setTimeout(show, Math.max(1500, from + AFTER_MS - Date.now()));
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [pathname, open, done, userId, goalKnown, areaKnown]);

  const finish = (how: "closed" | "finished") => {
    setOpen(false);
    setDone(true);
    try {
      localStorage.setItem(FINISHED, userId);
    } catch {
      // Private mode: the server's record is enough.
    }
    track("quick_questions_closed", { how, question });
    void finishQuickQuestions()
      .then(() => router.refresh())
      .catch(() => {});
  };

  const next = () => (at + 1 < questions.length ? setAt(at + 1) : finish("finished"));

  const answer = (a: QuickAnswer) => {
    haptic("selection");
    track("quick_question_answered", { question });
    // Saved behind them: a slow connection never holds up the next question.
    void saveQuickAnswer(a).catch(() => {});
    next();
  };

  return (
    <BottomSheet open={open} onClose={() => finish("closed")} title={question ? TITLE[question] : ""} desktopDialog>
      <p className="text-[15px] text-muted">
        {at + 1} of {questions.length}. One tap, and it helps us suggest the right things.
      </p>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={question} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18, ease: bezier.out }} className="mt-4">
          {question === "goal" && (
            <div className="grid grid-cols-2 gap-2.5">
              {MENU_GOALS.map((g) => (
                <Choice key={g.id} onClick={() => answer({ goal: g.id })}>
                  {g.short}
                </Choice>
              ))}
            </div>
          )}
          {question === "people" && (
            <div className="grid gap-2.5">
              {PEOPLE.map((p) => (
                <Choice key={p.label} onClick={() => answer({ adults: p.adults, kids: p.kids })}>
                  {p.label}
                </Choice>
              ))}
            </div>
          )}
          {question === "area" && (
            <div className="grid grid-cols-2 gap-2.5">
              {zones.map((z) => (
                <Choice key={z.slug} onClick={() => answer({ zone: z.slug })}>
                  {z.name}
                </Choice>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <button type="button" onClick={next} className="mt-4 h-12 w-full rounded-full text-[16px] font-semibold text-carbon/70 active:bg-carbon/5">
        {question === "area" ? "Somewhere else" : "Skip"}
      </button>
    </BottomSheet>
  );
}

function Choice({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-14 rounded-2xl bg-soft-mist px-4 py-3 text-left text-[16px] leading-tight font-semibold transition-transform active:scale-[0.97] active:bg-mint-pop">
      {children}
    </button>
  );
}
