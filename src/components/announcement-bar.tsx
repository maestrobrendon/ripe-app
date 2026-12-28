"use client";

import { useZone } from "@/components/zone-gate";
import { useSiteSettings } from "@/components/site-settings-provider";

/** One line on phones; the delivery area link joins it where there is room (checkout asks for the area anyway). */
export function AnnouncementBar() {
  const { zoneName, openPicker } = useZone();
  const { announcement } = useSiteSettings();

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-carbon px-4 py-2 text-center text-xs font-medium text-white sm:text-sm">
      <span>{announcement.text}</span>
      <button onClick={openPicker} className="hidden underline underline-offset-2 sm:inline">
        {zoneName ? `Delivering to ${zoneName}. Change` : "Set your delivery area"}
      </button>
    </div>
  );
}
