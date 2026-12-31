"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { Button } from "@/components/ui/button";
import { spring } from "@/lib/motion/tokens";
import { findMyArea, locateHelp } from "@/lib/locate";

type Zone = { slug: string; name: string; area: string };

type ZoneContextValue = {
  zoneName: string | null;
  openPicker: () => void;
};

const ZoneContext = createContext<ZoneContextValue>({ zoneName: null, openPicker: () => {} });

export function useZone() {
  return useContext(ZoneContext);
}

/**
 * The area question. It never opens by itself: people arrive to look at food,
 * and checkout asks for the address anyway. It's there from the header and
 * wherever a delivery day depends on it.
 */
export function ZoneProvider({
  children,
  initialZoneName,
}: {
  children: React.ReactNode;
  initialZoneName: string | null;
}) {
  const [zoneName, setZoneName] = useState(initialZoneName);
  const [open, setOpen] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  const [status, setStatus] = useState<"idle" | "locating" | "out-of-area">("idle");
  // Why "Use my location" didn't work, in words they can act on.
  const [note, setNote] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState(false);
  const router = useRouter();

  const openPicker = useCallback(() => setOpen(true), []);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open && zones.length === 0) {
      fetch("/api/zone")
        .then((r) => r.json())
        .then((d: { zones: Zone[] }) => setZones(d.zones))
        .catch(() => {});
    }
  }, [open, zones.length]);

  const applyZone = async (payload: { slug?: string; lat?: number; lng?: number }) => {
    setNote(null);
    let data: { zone?: { name: string }; outOfArea?: boolean };
    try {
      const res = await fetch("/api/zone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      data = await res.json();
      if (!res.ok && !data.outOfArea) throw new Error();
    } catch {
      setNote("That didn't save. Check your connection and pick your area again.");
      return;
    }
    if (data.outOfArea || !data.zone) {
      setStatus("out-of-area");
      return;
    }
    setZoneName(data.zone.name);
    setOpen(false);
    setStatus("idle");
    router.refresh();
  };

  const useLocation = async () => {
    setNote(null);
    setStatus("locating");
    const found = await findMyArea();
    if (found.kind === "zone") {
      setZoneName(found.zone.name);
      setOpen(false);
      setStatus("idle");
      router.refresh();
    } else if (found.kind === "outside") setStatus("out-of-area");
    else {
      setStatus("idle");
      setNote(locateHelp(found.reason, "Choose your zone below."));
    }
  };

  const dismiss = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, dismiss]);

  const joinWaitlist = async () => {
    const res = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    if (!res?.ok) {
      setNote(res?.status === 400 ? "That email doesn't look right." : "That didn't go through. Try again in a moment.");
      return;
    }
    setSaved(true);
  };

  return (
    <ZoneContext.Provider value={{ zoneName, openPicker }}>
      {children}
      <AnimatePresence>
        {open && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="zone-gate-title"
            className="fixed inset-0 z-(--z-dialog) flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={status === "out-of-area" ? undefined : dismiss}
              className="absolute inset-0 bg-scrim"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={spring.sheet}
              className="relative w-full max-w-md rounded-card border border-border bg-surface p-6"
            >
              {status === "out-of-area" ? (
                <>
                  <h2 id="zone-gate-title" className="text-lg font-semibold">
                    Not in your area yet
                  </h2>
                  <p className="mt-2 text-sm text-muted">
                    We do not deliver to your location yet. Leave your email and we will let you know when we do.
                  </p>
                  <AnimatePresence mode="wait">
                    {saved ? (
                      <motion.p
                        key="thanks"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-4 rounded-lg bg-sky-wash p-3 text-sm"
                      >
                        Thanks. We will be in touch.
                      </motion.p>
                    ) : (
                      <motion.div key="form" exit={{ opacity: 0 }} className="mt-4 flex gap-2">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="flex-1 rounded-lg border border-border px-3 py-2 text-sm"
                        />
                        <Button onClick={joinWaitlist} size="md">
                          Notify me
                        </Button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {note && !saved && (
                    <p role="alert" className="mt-2.5 text-sm text-[#9a2c00]">
                      {note}
                    </p>
                  )}
                  <button onClick={() => setStatus("idle")} className="mt-4 text-sm text-carbon underline">
                    Back
                  </button>
                </>
              ) : (
                <>
                  <h2 id="zone-gate-title" className="text-lg font-semibold">
                    Where should we deliver?
                  </h2>
                  <p className="mt-2 text-sm text-muted">
                    Delivery days and coverage depend on your area. Pick your zone to get started.
                  </p>

                  <Button onClick={useLocation} disabled={status === "locating"} className="mt-4 w-full">
                    {status === "locating" ? "Finding you…" : "Use my location"}
                  </Button>
                  {note && (
                    <p role="status" className="mt-2.5 text-sm text-muted">
                      {note}
                    </p>
                  )}

                  <div className="mt-4">
                    <label className="mb-1 block text-sm font-medium">Or choose your zone</label>
                    <select
                      defaultValue=""
                      onChange={(e) => e.target.value && applyZone({ slug: e.target.value })}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <option value="" disabled>
                        Select a Lagos zone
                      </option>
                      {zones.map((z) => (
                        <option key={z.slug} value={z.slug}>
                          {z.name} ({z.area})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button onClick={dismiss} className="mt-4 text-sm text-muted underline">
                    Skip for now
                  </button>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ZoneContext.Provider>
  );
}
