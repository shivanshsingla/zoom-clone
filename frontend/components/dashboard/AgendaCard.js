"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  MoreHorizontal,
  RefreshCw,
  X,
} from "lucide-react";
import { EmptyAgendaIllustration } from "@/components/ui/ZoomLogo";
import { MeetingCard } from "./MeetingCard";
import { formatShortAgendaDate, isSameLocalDay } from "@/lib/meetingUtils";
import {
  getCalendarBannerDismissed,
  setCalendarBannerDismissed,
} from "@/lib/api";

export function AgendaCard({
  meetings,
  loading = false,
  error = "",
  onRetry,
  onStartMeeting,
  onCopyInvite,
  onScheduleClick,
}) {
  const [selectedDate, setSelectedDate] = useState(null);
  const [bannerDismissed, setBannerDismissed] = useState(() =>
    getCalendarBannerDismissed()
  );
  const [activeTab, setActiveTab] = useState("today"); // today | upcoming | recent

  useEffect(() => {
    const t = setTimeout(() => setSelectedDate(new Date()), 0);
    return () => clearTimeout(t);
  }, []);

  const dismissBanner = () => {
    setBannerDismissed(true);
    setCalendarBannerDismissed(true);
  };

  const shiftDay = (delta) => {
    setSelectedDate((prev) => {
      const base = prev || new Date();
      const next = new Date(base);
      next.setDate(base.getDate() + delta);
      return next;
    });
  };

  const dayMeetings = selectedDate
    ? meetings
        .filter((m) => m.status !== "ended" && isSameLocalDay(m.scheduled_start, selectedDate))
        .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start))
    : [];

  const upcomingMeetings = meetings
    .filter((m) => m.status === "scheduled" || m.status === "active")
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));

  const recentMeetings = meetings
    .filter((m) => m.status === "ended")
    .sort((a, b) => new Date(b.ended_at || b.scheduled_start) - new Date(a.ended_at || a.scheduled_start));

  const visibleList =
    activeTab === "today"
      ? dayMeetings
      : activeTab === "upcoming"
      ? upcomingMeetings
      : recentMeetings;

  return (
    <section
      aria-label="Meetings Agenda"
      className="mt-4 w-full max-w-[580px] overflow-hidden rounded-[12px] border border-[var(--border-default)] bg-white shadow-[var(--shadow-card-subtle)]"
    >
      {/* Top Info Banner matching dashboard.png */}
      {!bannerDismissed && (
        <div className="m-3 flex items-start justify-between gap-3 rounded-[10px] border border-[#c2dbfa] bg-[#f5f9ff] px-3.5 py-2.5">
          <div className="flex items-start gap-2.5 text-[12px] leading-[1.45] text-[var(--text-body)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--zoom-blue-primary)]" />
            <span>
              You haven&apos;t connected your calendar yet.{" "}
              <button
                type="button"
                onClick={onScheduleClick}
                className="font-medium text-[var(--zoom-blue-primary)] hover:underline"
              >
                Schedule a meeting
              </button>{" "}
              to manage your sessions in one place.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dismiss calendar notice"
            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[#e8f2fd] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Centered Date Header + View Switcher */}
      <div className="border-b border-[var(--border-default)] px-4 pb-2.5 pt-2">
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setActiveTab("today")}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--zoom-blue-primary)]"
          >
            <span>{selectedDate ? formatShortAgendaDate(selectedDate) : "Today"}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(new Date());
                setActiveTab("today");
              }}
              className={`inline-flex h-[28px] items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors ${
                activeTab === "today"
                  ? "border-[#c5cbd3] bg-white text-[var(--text-primary)]"
                  : "border-transparent bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <CalendarIcon className="h-3 w-3" />
              <span>Today</span>
            </button>

            {activeTab === "today" && (
              <>
                <button
                  type="button"
                  onClick={() => shiftDay(-1)}
                  aria-label="Previous day"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftDay(1)}
                  aria-label="Next day"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          {/* Compact Upcoming / Recent Toggle */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("upcoming")}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                activeTab === "upcoming"
                  ? "bg-[var(--bg-info-banner)] text-[var(--zoom-blue-primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]"
              }`}
            >
              Upcoming ({upcomingMeetings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("recent")}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                activeTab === "recent"
                  ? "bg-[var(--bg-info-banner)] text-[var(--zoom-blue-primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]"
              }`}
            >
              Recent ({recentMeetings.length})
            </button>
            <Link
              href="/meetings"
              title="Open all meetings"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Body: Loading / Error / Meetings List / Empty State */}
      <div className="min-h-[240px] p-4">
        {loading ? (
          <div className="flex min-h-[184px] flex-col items-center justify-center gap-2 text-[13px] text-[var(--text-muted)]">
            <RefreshCw className="h-5 w-5 animate-spin text-[var(--zoom-blue-primary)]" />
            <span>Loading meetings from server...</span>
          </div>
        ) : error ? (
          <div className="flex min-h-[184px] flex-col items-center justify-center gap-2.5 px-4 text-center">
            <AlertCircle className="h-6 w-6 text-[#d9383a]" />
            <p className="text-[13px] font-medium text-[var(--text-primary)]">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-3.5 text-[12px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[#dceafb]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : visibleList.length === 0 ? (
          <div className="flex min-h-[184px] flex-col items-center justify-center py-6 text-center">
            <EmptyAgendaIllustration />
            <p className="mt-2 text-[13px] font-normal text-[var(--text-muted)]">
              {activeTab === "recent"
                ? "No recent meetings yet."
                : "No meetings scheduled."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleList.slice(0, 4).map((meeting) => (
              <MeetingCard
                key={meeting.id}
                meeting={meeting}
                variant={activeTab === "recent" ? "recent" : "upcoming"}
                compact={activeTab === "today"}
                onStart={onStartMeeting}
                onCopyInvite={onCopyInvite}
              />
            ))}
            {visibleList.length > 4 && (
              <div className="pt-1 text-center">
                <Link
                  href={`/meetings?tab=${activeTab === "recent" ? "recent" : "upcoming"}`}
                  className="text-[12px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
                >
                  View all {visibleList.length} meetings →
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
