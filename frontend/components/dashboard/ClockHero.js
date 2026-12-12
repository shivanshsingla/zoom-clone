"use client";

import { useEffect, useState } from "react";
import { formatFullDate, formatTimeClock } from "@/lib/meetingUtils";

export function ClockHero() {
  const [now, setNow] = useState(null);

  useEffect(() => {
    const immediate = setTimeout(() => setNow(new Date()), 0);
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => {
      clearTimeout(immediate);
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="flex flex-col items-center text-center">
      <div className="text-[38px] font-semibold leading-[1.15] tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
        {now ? formatTimeClock(now) : "--:--"}
      </div>
      <div className="mt-1 text-[14px] font-normal text-[var(--text-muted)]">
        {now ? formatFullDate(now) : "Loading date..."}
      </div>
    </div>
  );
}
