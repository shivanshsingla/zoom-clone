"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronLeft, Star, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ScheduleForm } from "@/components/meeting/ScheduleForm";
import { useToast } from "@/hooks/useToast";

function SchedulePageFormWrapper() {
  const searchParams = useSearchParams();
  return (
    <ScheduleForm
      initialDate={searchParams.get("date") || ""}
      initialTime={searchParams.get("time") || ""}
      initialPeriod={searchParams.get("period") || ""}
      returnTo={searchParams.get("from") || ""}
    />
  );
}

export default function ScheduleMeetingPage() {
  const { showToast } = useToast();
  const [promoVisible, setPromoVisible] = useState(true);

  const portalNav = [
    { label: "Home", href: "/", active: false },
    { label: "Meetings", href: "/meetings", active: true },
    { label: "Recordings", href: "/meetings?tab=recent", active: false },
    { label: "Settings", href: "/settings", active: false },
  ];

  return (
    <AppShell activeRail="schedule">
      {/* Top green strip matching schedule-meeting.png */}
      {promoVisible && (
        <div className="flex items-center justify-between border-b border-[#dcf2e4] bg-[var(--bg-promo-green)] px-4 py-2 text-[12px] text-[var(--text-body)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#23a55a]" />
            <span>
              <strong>Schedule with unique Meeting IDs.</strong> Shareable invitation links are generated automatically on save.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPromoVisible(false)}
            aria-label="Close banner"
            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-1 flex-col md:flex-row">
        {/* Left Portal Sidebar (#F7F6FB) matching schedule-meeting.png */}
        <aside className="hidden w-[210px] shrink-0 flex-col justify-between border-r border-[var(--border-default)] bg-[var(--bg-portal-sidebar)] p-3 md:flex">
          <div>
            <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              My Products
            </div>
            <nav className="mt-1 space-y-0.5">
              {portalNav.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`block rounded-[8px] px-3 py-2 text-[13px] font-medium transition-colors ${
                    item.active
                      ? "bg-[#e8f2fd] font-semibold text-[var(--zoom-blue-primary)]"
                      : "text-[var(--text-body)] hover:bg-black/[0.04]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="mt-6 px-3">
              <button
                type="button"
                onClick={() =>
                  showToast("Assignment demo — all core features are available.", {
                    type: "info",
                  })
                }
                className="inline-flex h-[32px] w-full items-center justify-center gap-1.5 rounded-full border border-[#a9d0fb] bg-white px-3 text-[12px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[var(--bg-info-banner)]"
              >
                <Star className="h-3.5 w-3.5 fill-current" />
                <span>Upgrade to Pro</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Schedule Form Area */}
        <div className="flex-1 bg-white px-6 py-6 sm:px-10">
          <Link
            href="/meetings"
            className="mb-3 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Back to Meetings</span>
          </Link>

          <Suspense fallback={<div className="py-6 text-[13px] text-[var(--text-muted)]">Loading schedule form...</div>}>
            <SchedulePageFormWrapper />
          </Suspense>
        </div>
      </div>
    </AppShell>
  );
}
