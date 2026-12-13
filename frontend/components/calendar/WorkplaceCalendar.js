"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Copy,
  Edit3,
  Info,
  List,
  ListFilter,
  Play,
  Plus,
  RotateCw,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  addDays,
  addMonths,
  formatCalendarHeading,
  formatHourLabel,
  getMonthMatrix,
  getScheduleQueryForSlot,
  getVisibleRangeDays,
  isSameDay,
  layoutDayMeetings,
  toLocalDateKey,
} from "@/lib/calendarUtils";
import {
  formatMeetingCode,
  formatTimeRange,
  getInitials,
} from "@/lib/meetingUtils";
import {
  setCalendarBannerDismissed,
} from "@/lib/api";

const HOUR_HEIGHT = 52; // px per hour (12 AM .. 11 PM)
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const VIEW_LABELS = {
  day: "Day",
  work_week: "Work week",
  week: "Week",
  month: "Month",
};

function parseLocalDateParam(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const parsed = new Date(y, m - 1, d);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isWeekendDate(date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function WorkplaceCalendar({
  user,
  meetings,
  loading,
  loadError,
  initialDateStr = "",
  initialBannerDismissed = false,
  busyCode,
  onRefresh,
  onStartMeeting,
  onEditMeeting,
  onCopyInvite,
  onDeleteMeeting,
  onOpenListTab,
}) {
  const router = useRouter();
  const gridScrollRef = useRef(null);

  const [today] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(
    () => parseLocalDateParam(initialDateStr) || new Date()
  );
  const [miniMonthDate, setMiniMonthDate] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [viewMode, setViewMode] = useState(() => {
    const requested = parseLocalDateParam(initialDateStr);
    return requested && isWeekendDate(requested) ? "week" : "work_week";
  });
  const [bannerDismissed, setBannerDismissed] = useState(initialBannerDismissed);
  const [ownerVisible, setOwnerVisible] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all"); // all | upcoming | ended | hide_sample
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState(null);

  const visibleDays = useMemo(
    () => getVisibleRangeDays(selectedDate, viewMode),
    [selectedDate, viewMode]
  );

  const miniCells = useMemo(() => getMonthMatrix(miniMonthDate), [miniMonthDate]);

  const filteredMeetings = useMemo(() => {
    if (!ownerVisible) return [];
    return meetings.filter((m) => {
      if (statusFilter === "upcoming") {
        return m.status === "scheduled" || m.status === "active";
      }
      if (statusFilter === "ended") {
        return m.status === "ended";
      }
      if (statusFilter === "hide_sample") {
        return !m.is_sample;
      }
      return m.status !== "cancelled";
    });
  }, [meetings, ownerVisible, statusFilter]);

  const meetingsByDayKey = useMemo(() => {
    const map = {};
    for (const m of filteredMeetings) {
      if (!m.scheduled_start) continue;
      const key = toLocalDateKey(new Date(m.scheduled_start));
      if (!map[key]) map[key] = [];
      map[key].push(m);
    }
    return map;
  }, [filteredMeetings]);

  const upcomingCount = useMemo(
    () => meetings.filter((m) => m.status === "scheduled" || m.status === "active").length,
    [meetings]
  );
  const recentCount = useMemo(
    () => meetings.filter((m) => m.status === "ended").length,
    [meetings]
  );

  // Scroll hourly grid smoothly to earliest visible meeting if outside initial 12AM-10AM window
  useEffect(() => {
    const container = gridScrollRef.current;
    if (!container || viewMode === "month") return;

    const visibleKeys = new Set(visibleDays.map((d) => toLocalDateKey(d)));
    const visibleEvents = filteredMeetings.filter(
      (m) => m.scheduled_start && visibleKeys.has(toLocalDateKey(new Date(m.scheduled_start)))
    );

    if (visibleEvents.length > 0) {
      const minHour = Math.min(
        ...visibleEvents.map((m) => new Date(m.scheduled_start).getHours())
      );
      if (minHour >= 9) {
        container.scrollTop = Math.max(0, (minHour - 2) * HOUR_HEIGHT);
        return;
      }
    }
    container.scrollTop = 0;
  }, [viewMode, visibleDays, filteredMeetings]);

  const dismissBanner = () => {
    setBannerDismissed(true);
    setCalendarBannerDismissed(true);
  };

  const handleToday = () => {
    const now = new Date();
    setSelectedDate(now);
    setMiniMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
    if (viewMode === "work_week" && isWeekendDate(now)) {
      setViewMode("week");
    }
  };

  const shiftMainPeriod = (delta) => {
    setSelectedDate((prev) => {
      const next =
        viewMode === "month"
          ? addMonths(prev, delta)
          : viewMode === "day"
          ? addDays(prev, delta)
          : addDays(prev, delta * 7);
      setMiniMonthDate(new Date(next.getFullYear(), next.getMonth(), 1));
      return next;
    });
  };

  const selectMiniDate = (dayDate) => {
    setSelectedDate(dayDate);
    if (viewMode === "work_week" && isWeekendDate(dayDate)) {
      setViewMode("week");
    }
    if (
      dayDate.getMonth() !== miniMonthDate.getMonth() ||
      dayDate.getFullYear() !== miniMonthDate.getFullYear()
    ) {
      setMiniMonthDate(new Date(dayDate.getFullYear(), dayDate.getMonth(), 1));
    }
  };

  const currentMinutesNow = today.getHours() * 60 + today.getMinutes();

  return (
    <div className="flex flex-1 flex-col bg-[var(--bg-rail)] p-0 md:pb-2 md:pr-2">
      <div className="flex flex-1 flex-col overflow-hidden bg-white md:rounded-[12px] md:border md:border-[#e6e9ed]">
        {/* Top Calendar Connection Information Banner matching Zoom reference */}
        {!bannerDismissed && (
          <div className="mx-3 mt-2.5 flex items-center justify-between gap-3 rounded-[10px] border border-[#cfe0fa] bg-[#f4f8ff] px-3.5 py-2 text-[13px] text-[var(--text-body)]">
            <div className="flex items-center gap-2.5">
              <Info className="h-4 w-4 shrink-0 text-[var(--zoom-blue-primary)]" />
              <span>
                You haven&apos;t connected your calendar yet.{" "}
                <button
                  type="button"
                  onClick={() => setConnectModalOpen(true)}
                  className="font-medium text-[var(--zoom-blue-primary)] hover:underline"
                >
                  Connect now
                </button>{" "}
                to manage all your meetings and events in one place.
              </span>
            </div>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss calendar connection banner"
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[#e8f2fd] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Two-Pane Calendar Layout */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left Calendar Control Panel */}
          <aside
            aria-label="Calendar controls"
            className="w-full shrink-0 border-b border-[#e6e9ed] bg-white px-4 pb-4 pt-3.5 lg:w-[244px] lg:border-b-0 lg:border-r"
          >
            {/* Connect Calendar + Blue Circular Plus Button */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setConnectModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Connect calendar</span>
              </button>

              <Link
                href={`/schedule?date=${encodeURIComponent(toLocalDateKey(selectedDate))}`}
                aria-label="Schedule new meeting"
                title="Schedule a meeting"
                className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-[var(--zoom-blue-brand)] text-white shadow-sm transition-colors hover:bg-[var(--zoom-blue-hover)]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.4} />
              </Link>
            </div>

            {/* Mini Monthly Calendar */}
            <div className="mt-4">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setMiniMonthDate((d) => addMonths(d, -12))}
                    aria-label="Previous year"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMiniMonthDate((d) => addMonths(d, -1))}
                    aria-label="Previous month"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {miniMonthDate.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </span>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setMiniMonthDate((d) => addMonths(d, 1))}
                    aria-label="Next month"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMiniMonthDate((d) => addMonths(d, 12))}
                    aria-label="Next year"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronsRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-7 text-center text-[11px] font-medium text-[var(--text-muted)]">
                {["S", "M", "T", "W", "T", "F", "S"].map((w, idx) => (
                  <div key={idx} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5 text-center text-[12px]">
                {miniCells.map((cellDate) => {
                  const inMonth = cellDate.getMonth() === miniMonthDate.getMonth();
                  const isTodayCell = isSameDay(cellDate, today);
                  const isSelectedCell = isSameDay(cellDate, selectedDate);
                  const key = toLocalDateKey(cellDate);
                  const hasMeetings = (meetingsByDayKey[key]?.length || 0) > 0;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectMiniDate(cellDate)}
                      className="relative mx-auto flex h-[28px] w-[28px] items-center justify-center rounded-full transition-colors"
                      aria-label={cellDate.toDateString()}
                    >
                      <span
                        className={`flex h-[26px] w-[26px] items-center justify-center rounded-full text-[12px] ${
                          isTodayCell
                            ? "bg-[#dbeafe] font-semibold text-[var(--zoom-blue-brand)]"
                            : isSelectedCell
                            ? "bg-[var(--zoom-blue-primary)] font-semibold text-white"
                            : inMonth
                            ? "text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                            : "text-[#9ca3af] hover:bg-[var(--bg-surface-subtle)]"
                        }`}
                      >
                        {cellDate.getDate()}
                      </span>
                      {hasMeetings && (
                        <span
                          className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                            isSelectedCell && !isTodayCell
                              ? "bg-white"
                              : "bg-[var(--zoom-blue-primary)]"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Calendar Owner Toggle Row */}
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setOwnerVisible((v) => !v)}
                className="flex w-full items-center gap-2.5 rounded-[8px] px-1 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    ownerVisible
                      ? "border-[var(--zoom-blue-primary)] bg-white"
                      : "border-[#c5cbd3] bg-white"
                  }`}
                >
                  {ownerVisible && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--zoom-blue-primary)]" />
                  )}
                </span>
                <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--zoom-blue-primary)] text-[10px] font-semibold text-white">
                  {getInitials(user?.name)}
                </span>
                <span className="truncate text-[13px] text-[var(--text-body)]">
                  {user?.name || "Alex Morgan"}
                </span>
              </button>
            </div>

            {/* Secondary Assignment List Access */}
            <div className="mt-4 border-t border-[#eef0f3] pt-3">
              <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Meeting Lists
              </div>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => onOpenListTab("upcoming")}
                  className="flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-[12px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                >
                  <span>Upcoming meetings</span>
                  <span className="rounded-full bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]">
                    {upcomingCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenListTab("recent")}
                  className="flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-[12px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                >
                  <span>Previous / Recent</span>
                  <span className="rounded-full bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]">
                    {recentCount}
                  </span>
                </button>
              </div>
            </div>
          </aside>

          {/* Right Main Calendar Panel */}
          <div className="flex min-w-0 flex-1 flex-col bg-white">
            {/* Calendar Toolbar Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef0f3] px-4 py-2.5">
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleToday}
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-[#d0d5dd] bg-white px-3 text-[13px] font-medium text-[var(--text-body)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
                >
                  <CalendarIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Today</span>
                </button>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => shiftMainPeriod(-1)}
                    aria-label="Previous period"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMainPeriod(1)}
                    aria-label="Next period"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <h1 className="text-[18px] font-normal tracking-tight text-[var(--text-body)] sm:text-[19px]">
                  {formatCalendarHeading(selectedDate, viewMode)}
                </h1>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Refresh calendar"
                  aria-label="Refresh calendar"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                >
                  <RotateCw className={`h-4 w-4 ${loading ? "animate-spin text-[var(--zoom-blue-primary)]" : ""}`} />
                </button>

                {/* Filter Menu */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMenuOpen((o) => !o);
                      setViewMenuOpen(false);
                    }}
                    title="Filter meetings"
                    aria-label="Filter meetings"
                    className={`flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors ${
                      statusFilter !== "all"
                        ? "bg-[var(--zoom-blue-tint-btn)] text-[var(--zoom-blue-primary)]"
                        : "text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                    }`}
                  >
                    <ListFilter className="h-4 w-4" />
                  </button>

                  {filterMenuOpen && (
                    <div className="absolute right-0 top-9 z-30 w-[195px] rounded-[10px] border border-[var(--border-default)] bg-white p-1.5 text-[12px] shadow-[var(--shadow-modal)]">
                      {[
                        { id: "all", label: "All meetings" },
                        { id: "upcoming", label: "Upcoming & Active" },
                        { id: "ended", label: "Completed / Ended" },
                        { id: "hide_sample", label: "My Meetings Only" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setStatusFilter(opt.id);
                            setFilterMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                        >
                          <span>{opt.label}</span>
                          {statusFilter === opt.id && (
                            <Check className="h-3.5 w-3.5 text-[var(--zoom-blue-primary)]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* View Selector Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMenuOpen((o) => !o);
                      setFilterMenuOpen(false);
                    }}
                    className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <span>{VIEW_LABELS[viewMode]}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  </button>

                  {viewMenuOpen && (
                    <div className="absolute right-0 top-9 z-30 w-[160px] rounded-[10px] border border-[var(--border-default)] bg-white p-1.5 text-[12px] shadow-[var(--shadow-modal)]">
                      {Object.entries(VIEW_LABELS).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setViewMode(key);
                            setViewMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-subtle)]"
                        >
                          <span>{label}</span>
                          {viewMode === key && (
                            <Check className="h-3.5 w-3.5 text-[var(--zoom-blue-primary)]" />
                          )}
                        </button>
                      ))}
                      <div className="my-1 border-t border-[#eef0f3]" />
                      <button
                        type="button"
                        onClick={() => {
                          setViewMenuOpen(false);
                          onOpenListTab("upcoming");
                        }}
                        className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[var(--zoom-blue-primary)] hover:bg-[var(--bg-info-banner)]"
                      >
                        <List className="h-3.5 w-3.5" />
                        <span>Upcoming List</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Error State Banner */}
            {loadError && (
              <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-[8px] border border-[#f5c2c2] bg-[#fdecec] px-3.5 py-2 text-[12px] text-[#b42318]">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Calendar Grid Content */}
            {viewMode === "month" ? (
              <div className="flex flex-1 flex-col overflow-auto">
                <div className="grid grid-cols-7 border-b border-[#e6e9ed] text-center text-[12px] font-medium text-[var(--text-muted)]">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                    <div key={d} className="border-l border-[#eef0f3] py-2 first:border-l-0">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="grid flex-1 grid-cols-7 auto-rows-[minmax(104px,1fr)]">
                  {visibleDays.map((dayDate) => {
                    const key = toLocalDateKey(dayDate);
                    const inMonth = dayDate.getMonth() === selectedDate.getMonth();
                    const isTodayDay = isSameDay(dayDate, today);
                    const dayItems = (meetingsByDayKey[key] || []).sort(
                      (a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start)
                    );

                    return (
                      <div
                        key={key}
                        onClick={() => router.push(getScheduleQueryForSlot(dayDate, 10))}
                        className="cursor-pointer border-b border-l border-[#eef0f3] p-1.5 transition-colors hover:bg-[#fafcff] first:border-l-0"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] ${
                              isTodayDay
                                ? "bg-[var(--zoom-blue-primary)] font-semibold text-white"
                                : isSameDay(dayDate, selectedDate)
                                ? "bg-[#e8f2fd] font-semibold text-[var(--zoom-blue-primary)]"
                                : inMonth
                                ? "font-medium text-[var(--text-body)]"
                                : "text-[#9ca3af]"
                            }`}
                          >
                            {dayDate.getDate()}
                          </span>
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayItems.slice(0, 3).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMeeting(m);
                              }}
                              className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium ${
                                m.status === "ended"
                                  ? "bg-[#f2f4f6] text-[#68696b]"
                                  : m.is_sample
                                  ? "border-l-2 border-[#64748b] bg-[#f4f5f7] text-[#334155]"
                                  : "border-l-2 border-[var(--zoom-blue-primary)] bg-[#e8f2fd] text-[#0d213f]"
                              }`}
                            >
                              {new Date(m.scheduled_start).toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}{" "}
                              {m.title}
                            </button>
                          ))}
                          {dayItems.length > 3 && (
                            <div className="px-1 text-[10px] font-medium text-[var(--text-muted)]">
                              +{dayItems.length - 3} more
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Day Column Header Row */}
                <div className="flex shrink-0 border-b border-[#e6e9ed] bg-white pr-[6px]">
                  <div className="w-[56px] shrink-0" />
                  <div
                    className="grid flex-1"
                    style={{
                      gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {visibleDays.map((dayDate) => {
                      const isTodayCol = isSameDay(dayDate, today);
                      const isSelectedCol = isSameDay(dayDate, selectedDate);
                      const weekday = dayDate.toLocaleDateString("en-US", {
                        weekday: "short",
                      });
                      return (
                        <button
                          key={toLocalDateKey(dayDate)}
                          type="button"
                          onClick={() => setSelectedDate(dayDate)}
                          className="flex h-[36px] items-center justify-center gap-1 border-l border-[#eef0f3] text-[12px] font-medium transition-colors hover:bg-[#fafcff]"
                        >
                          <span
                            className={
                              isTodayCol || isSelectedCol
                                ? "font-semibold text-[var(--zoom-blue-primary)]"
                                : "text-[#4b5563]"
                            }
                          >
                            {weekday}
                          </span>
                          <span
                            className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1 text-[12px] ${
                              isTodayCol
                                ? "bg-[var(--zoom-blue-primary)] font-semibold text-white"
                                : isSelectedCol
                                ? "bg-[#e8f2fd] font-semibold text-[var(--zoom-blue-primary)]"
                                : "text-[#4b5563]"
                            }`}
                          >
                            {dayDate.getDate()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vertically Scrollable Hourly Grid */}
                <div
                  ref={gridScrollRef}
                  className="relative h-[560px] flex-1 overflow-y-auto bg-white lg:h-[calc(100vh-195px)]"
                >
                  <div
                    className="relative flex"
                    style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                  >
                    {/* Left Hour Gutter */}
                    <div className="relative w-[56px] shrink-0 select-none bg-white">
                      {HOURS.map((h) => (
                        <div
                          key={h}
                          style={{ height: `${HOUR_HEIGHT}px` }}
                          className="relative"
                        >
                          {h > 0 && (
                            <span className="absolute -top-[7px] right-2 text-[10px] font-normal text-[#86909f]">
                              {formatHourLabel(h)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Day Columns Container */}
                    <div
                      className="relative grid flex-1"
                      style={{
                        gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {visibleDays.map((dayDate) => {
                        const key = toLocalDateKey(dayDate);
                        const positioned = layoutDayMeetings(meetingsByDayKey[key] || []);
                        const isTodayCol = isSameDay(dayDate, today);

                        return (
                          <div
                            key={key}
                            className="relative border-l border-[#eef0f3]"
                          >
                            {/* Interactive Hourly Slots */}
                            {HOURS.map((h) => (
                              <button
                                key={h}
                                type="button"
                                onClick={() => router.push(getScheduleQueryForSlot(dayDate, h))}
                                aria-label={`Schedule meeting on ${dayDate.toDateString()} at ${formatHourLabel(h) || "12 AM"}`}
                                style={{ height: `${HOUR_HEIGHT}px` }}
                                className="block w-full border-b border-[#eef0f3] text-left transition-colors hover:bg-[#f5f9ff]"
                              />
                            ))}

                            {/* Current Time Hairline */}
                            {isTodayCol && (
                              <div
                                className="pointer-events-none absolute left-0 right-0 z-10 flex items-center"
                                style={{
                                  top: `${(currentMinutesNow / 60) * HOUR_HEIGHT}px`,
                                }}
                              >
                                <span className="-ml-1 h-2 w-2 rounded-full bg-[var(--zoom-blue-brand)]" />
                                <span className="h-[1.5px] flex-1 bg-[var(--zoom-blue-brand)]" />
                              </div>
                            )}

                            {/* Scheduled Meeting Event Blocks */}
                            {positioned.map((item) => {
                              const { meeting, startMinutes, actualDuration, col, totalCols } = item;
                              const topPx = (startMinutes / 60) * HOUR_HEIGHT + 1;
                              const heightPx = Math.max(
                                24,
                                (Math.max(25, actualDuration) / 60) * HOUR_HEIGHT - 2
                              );
                              const widthPct = 100 / totalCols;
                              const leftPct = col * widthPct;

                              return (
                                <button
                                  key={meeting.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedMeeting(meeting);
                                  }}
                                  style={{
                                    top: `${topPx}px`,
                                    height: `${heightPx}px`,
                                    left: `calc(${leftPct}% + 2px)`,
                                    width: `calc(${widthPct}% - 4px)`,
                                  }}
                                  className={`absolute z-10 overflow-hidden rounded-[6px] border-l-[3px] px-2 py-1 text-left shadow-xs transition-shadow hover:shadow-md ${
                                    meeting.status === "ended"
                                      ? "border-[#94a3b8] bg-[#f4f5f7] text-[#68696b]"
                                      : meeting.is_sample
                                      ? "border-[#64748b] bg-[#f1f5f9] text-[#0f172a]"
                                      : meeting.status === "active"
                                      ? "border-[#23a55a] bg-[#effaf3] text-[#0d213f]"
                                      : "border-[var(--zoom-blue-primary)] bg-[#e8f2fd] text-[#0d213f]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="truncate text-[11px] font-semibold">
                                      {meeting.title}
                                    </span>
                                    {meeting.is_sample && (
                                      <span className="shrink-0 rounded bg-white/80 px-1 text-[9px] font-medium text-[#64748b]">
                                        Sample
                                      </span>
                                    )}
                                  </div>
                                  {heightPx >= 36 && (
                                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                                      {formatTimeRange(
                                        meeting.scheduled_start,
                                        meeting.duration_minutes
                                      )}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Connect External Calendar Honest Placeholder Modal */}
      <Modal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Connect External Calendar"
        maxWidth="max-w-[440px]"
      >
        <div className="space-y-3 text-[13px] text-[var(--text-body)]">
          <p>
            External Google Calendar and Microsoft Outlook OAuth synchronization is unavailable in this independent full-stack assignment prototype.
          </p>
          <p className="text-[var(--text-muted)]">
            All meetings you schedule or start here are persisted directly in the FastAPI + SQLite backend and appear automatically on your Workplace Calendar.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConnectModalOpen(false)}
              className="h-[34px] rounded-[8px] bg-[var(--bg-surface-subtle)] px-3.5 text-[13px] font-medium text-[var(--text-body)]"
            >
              Close
            </button>
            <Link
              href={`/schedule?date=${encodeURIComponent(toLocalDateKey(selectedDate))}`}
              className="inline-flex h-[34px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
            >
              Schedule a Meeting
            </Link>
          </div>
        </div>
      </Modal>

      {/* Event Details Modal */}
      <Modal
        isOpen={Boolean(selectedMeeting)}
        onClose={() => setSelectedMeeting(null)}
        title={selectedMeeting?.title || "Meeting Details"}
        maxWidth="max-w-[460px]"
      >
        {selectedMeeting && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  selectedMeeting.status === "ended"
                    ? "bg-[#f2f4f6] text-[#68696b]"
                    : selectedMeeting.status === "active"
                    ? "bg-[#e7f7ed] text-[#15803d]"
                    : "bg-[#e8f2fd] text-[var(--zoom-blue-primary)]"
                }`}
              >
                {selectedMeeting.status === "ended"
                  ? "Completed"
                  : selectedMeeting.status === "active"
                  ? "Live Active"
                  : "Scheduled"}
              </span>
              {selectedMeeting.is_sample && (
                <span className="rounded-full bg-[#eff1f3] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  Sample (Read-only)
                </span>
              )}
            </div>

            <div className="space-y-2 rounded-[10px] border border-[var(--border-default)] bg-[#fafcff] p-3 text-[13px]">
              <div className="flex items-center gap-2 text-[var(--text-body)]">
                <Clock className="h-4 w-4 text-[var(--zoom-blue-primary)]" />
                <span>
                  {selectedMeeting.scheduled_start
                    ? `${new Date(selectedMeeting.scheduled_start).toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })} · ${formatTimeRange(
                        selectedMeeting.scheduled_start,
                        selectedMeeting.duration_minutes
                      )}`
                    : `${selectedMeeting.duration_minutes} min`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[var(--text-muted)]">
                <Video className="h-4 w-4" />
                <span>Meeting ID: {formatMeetingCode(selectedMeeting.meeting_code)}</span>
              </div>
              {selectedMeeting.description && (
                <p className="pt-1 text-[12px] text-[var(--text-muted)]">
                  {selectedMeeting.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {selectedMeeting.status !== "ended" &&
                  (selectedMeeting.has_host_control || selectedMeeting.status === "active") && (
                    <button
                      type="button"
                      disabled={busyCode === selectedMeeting.meeting_code}
                      onClick={() => {
                        const m = selectedMeeting;
                        setSelectedMeeting(null);
                        onStartMeeting(m);
                      }}
                      className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-3.5 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{selectedMeeting.status === "active" ? "Join" : "Start"}</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => {
                    const m = selectedMeeting;
                    setSelectedMeeting(null);
                    onCopyInvite(m);
                  }}
                  className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-white px-3 text-[12px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Invite</span>
                </button>
              </div>

              {!selectedMeeting.is_sample &&
                selectedMeeting.has_host_control &&
                selectedMeeting.status !== "ended" && (
                  <div className="flex items-center gap-1.5">
                    {selectedMeeting.status === "scheduled" && (
                      <button
                        type="button"
                        onClick={() => {
                          const m = selectedMeeting;
                          setSelectedMeeting(null);
                          onEditMeeting(m);
                        }}
                        className="inline-flex h-[34px] items-center gap-1 rounded-[8px] border border-[var(--border-default)] px-2.5 text-[12px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyCode === selectedMeeting.meeting_code}
                      onClick={() => {
                        const m = selectedMeeting;
                        setSelectedMeeting(null);
                        onDeleteMeeting(m);
                      }}
                      className="inline-flex h-[34px] items-center gap-1 rounded-[8px] border border-[#f5c2c2] px-2.5 text-[12px] font-medium text-[#b42318] hover:bg-[#fdecec] disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{selectedMeeting.status === "active" ? "Cancel" : "Delete"}</span>
                    </button>
                  </div>
                )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
