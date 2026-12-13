"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Calendar, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { createScheduledMeeting } from "@/lib/api";
import { toLocalDateKey } from "@/lib/calendarUtils";
import { useToast } from "@/hooks/useToast";

const TIME_OPTIONS = [
  "12:00",
  "12:30",
  "1:00",
  "1:30",
  "2:00",
  "2:30",
  "3:00",
  "3:30",
  "4:00",
  "4:30",
  "5:00",
  "5:30",
  "6:00",
  "6:30",
  "7:00",
  "7:30",
  "8:00",
  "8:30",
  "9:00",
  "9:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
];

const TIMEZONE_OPTIONS = [
  { label: "(GMT+5:30) India", offsetMinutes: 330 },
  { label: "(GMT-8:00) Pacific Time (US and Canada)", offsetMinutes: -480 },
  { label: "(GMT-5:00) Eastern Time (US and Canada)", offsetMinutes: -300 },
  { label: "(GMT+0:00) UTC", offsetMinutes: 0 },
  { label: "(GMT+1:00) Central European Time", offsetMinutes: 60 },
];

function getDefaultTimezoneLabel() {
  const offset = -new Date().getTimezoneOffset();
  const match = TIMEZONE_OPTIONS.find((t) => t.offsetMinutes === offset);
  return match ? match.label : "(GMT+0:00) UTC";
}

function getDefaultScheduleValues(tzLabel) {
  const tzObj = TIMEZONE_OPTIONS.find((t) => t.label === tzLabel);
  const offsetMinutes = tzObj ? tzObj.offsetMinutes : 0;
  // Project 60 minutes into the future in the selected timezone's wall clock
  const target = new Date(Date.now() + (60 + offsetMinutes) * 60 * 1000);
  const yyyy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(target.getUTCDate()).padStart(2, "0");

  let hours = target.getUTCHours();
  const mins = target.getUTCMinutes() < 30 ? "30" : "00";
  if (mins === "00") {
    hours = (hours + 1) % 24;
  }
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;

  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${displayHour}:${mins}`,
    period,
  };
}

function toUtcIsoFromSelectedTimezone(dateStr, timeStr, period, timezoneLabel) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hourRaw, minRaw] = timeStr.split(":").map(Number);
  let hour24 = hourRaw % 12;
  if (period === "PM") hour24 += 12;

  const tzObj = TIMEZONE_OPTIONS.find((t) => t.label === timezoneLabel);
  const offsetMinutes = tzObj ? tzObj.offsetMinutes : 0;

  // Compute UTC epoch by subtracting selected timezone offset from wall-clock UTC milliseconds
  const wallClockMs = Date.UTC(y, m - 1, d, hour24, minRaw, 0, 0);
  return new Date(wallClockMs - offsetMinutes * 60 * 1000).toISOString();
}

export function ScheduleForm({
  initialDate = "",
  initialTime = "",
  initialPeriod = "",
  returnTo = "",
} = {}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [defaultTz] = useState(() => getDefaultTimezoneLabel());
  const [defaults] = useState(() => getDefaultScheduleValues(defaultTz));

  const validInitialDate = /^\d{4}-\d{2}-\d{2}$/.test(initialDate)
    ? initialDate
    : defaults.dateStr;
  const validInitialTime = TIME_OPTIONS.includes(initialTime)
    ? initialTime
    : defaults.timeStr;
  const validInitialPeriod =
    initialPeriod === "AM" || initialPeriod === "PM" ? initialPeriod : defaults.period;

  const [title, setTitle] = useState("My Meeting");
  const [showDescription, setShowDescription] = useState(false);
  const [description, setDescription] = useState("");
  const [dateStr, setDateStr] = useState(validInitialDate);
  const [timeStr, setTimeStr] = useState(validInitialTime);
  const [period, setPeriod] = useState(validInitialPeriod);
  const [durationHr, setDurationHr] = useState(0);
  const [durationMin, setDurationMin] = useState(40);
  const [timezone, setTimezone] = useState(defaultTz);
  const [hostVideoOn, setHostVideoOn] = useState(false);
  const [participantVideoOn, setParticipantVideoOn] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");
    const nextErrors = {};
    if (!title.trim()) {
      nextErrors.title = "Meeting topic is required.";
    }
    if (!dateStr) {
      nextErrors.date = "Please choose a valid date.";
    }
    const totalMinutes = Number(durationHr) * 60 + Number(durationMin);
    if (totalMinutes <= 0) {
      nextErrors.duration = "Duration must be greater than 0 minutes.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const scheduledAtUtc = toUtcIsoFromSelectedTimezone(
      dateStr,
      timeStr,
      period,
      timezone
    );

    if (new Date(scheduledAtUtc).getTime() <= Date.now() - 60_000) {
      setErrors({ date: "Scheduled meeting time cannot be in the past." });
      return;
    }

    setSaving(true);
    try {
      const created = await createScheduledMeeting({
        title: title.trim(),
        description,
        scheduled_at: scheduledAtUtc,
        duration_minutes: totalMinutes,
        timezone,
        host_video_enabled: hostVideoOn,
        participant_video_enabled: participantVideoOn,
      });

      showToast("Meeting scheduled and saved to SQLite", { type: "success" });
      if (returnTo === "list") {
        router.push("/meetings?tab=upcoming");
      } else {
        const scheduledLocalDate = created?.scheduled_start
          ? toLocalDateKey(new Date(created.scheduled_start))
          : dateStr;
        router.push(`/meetings?date=${encodeURIComponent(scheduledLocalDate || dateStr)}`);
      }
    } catch (err) {
      setSubmitError(err?.message || "Failed to schedule meeting.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-[740px]">
      <h1 className="text-[22px] font-bold text-[var(--text-heading-dark)]">
        Schedule Meeting
      </h1>

      {submitError && (
        <div className="mt-4 flex max-w-[570px] items-start gap-2 rounded-[8px] border border-[#f5c2c2] bg-[#fdecec] px-3.5 py-2.5 text-[13px] text-[#b42318]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="mt-6 space-y-5">
        {/* Topic */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <label
            htmlFor="schedule-topic"
            className="pt-2 text-[13px] font-medium text-[var(--text-body)]"
          >
            <span className="text-[#d9383a]">*</span> Topic
          </label>
          <div>
            <input
              id="schedule-topic"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              className={`h-[36px] w-full max-w-[420px] rounded-[8px] border px-3 text-[13px] text-[var(--text-primary)] outline-none ${
                errors.title
                  ? "border-[#d9383a]"
                  : "border-[var(--border-input)] focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
              }`}
            />
            {errors.title && (
              <p className="mt-1 text-[12px] text-[#d9383a]">{errors.title}</p>
            )}

            {!showDescription ? (
              <button
                type="button"
                onClick={() => setShowDescription(true)}
                className="mt-2 flex items-center gap-1 text-[12px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Description</span>
              </button>
            ) : (
              <div className="mt-2.5 max-w-[420px]">
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter optional meeting description or agenda..."
                  className="w-full rounded-[8px] border border-[var(--border-input)] p-2.5 text-[13px] text-[var(--text-body)] outline-none focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
                />
              </div>
            )}
          </div>
        </div>

        {/* When */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-center">
          <label className="text-[13px] font-medium text-[var(--text-body)]">When</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Meeting date"
              value={dateStr}
              onChange={(e) => {
                setDateStr(e.target.value);
                setErrors((prev) => ({ ...prev, date: undefined }));
              }}
              className="h-[36px] rounded-[8px] border border-[var(--border-input)] bg-white pl-3 pr-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
            />

            <select
              aria-label="Start time"
              value={timeStr}
              onChange={(e) => {
                setTimeStr(e.target.value);
                setErrors((prev) => ({ ...prev, date: undefined }));
              }}
              className="h-[36px] rounded-[8px] border border-[var(--border-input)] bg-white px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="AM or PM"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setErrors((prev) => ({ ...prev, date: undefined }));
              }}
              className="h-[36px] rounded-[8px] border border-[var(--border-input)] bg-white px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </div>
          {errors.date && (
            <p className="text-[12px] text-[#d9383a] sm:col-start-2">{errors.date}</p>
          )}
        </div>

        {/* Duration */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <label className="pt-2 text-[13px] font-medium text-[var(--text-body)]">
            Duration
          </label>
          <div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Duration hours"
                value={durationHr}
                onChange={(e) => {
                  setDurationHr(Number(e.target.value));
                  setErrors((prev) => ({ ...prev, duration: undefined }));
                }}
                className="h-[36px] w-[78px] rounded-[8px] border border-[var(--border-input)] bg-white px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
              >
                {[0, 1, 2, 3, 4].map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              <span className="text-[13px] text-[var(--text-muted)]">hr</span>

              <select
                aria-label="Duration minutes"
                value={durationMin}
                onChange={(e) => {
                  setDurationMin(Number(e.target.value));
                  setErrors((prev) => ({ ...prev, duration: undefined }));
                }}
                className="h-[36px] w-[78px] rounded-[8px] border border-[var(--border-input)] bg-white px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
              >
                {[0, 15, 30, 40, 45].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <span className="text-[13px] text-[var(--text-muted)]">min</span>
            </div>

            {errors.duration && (
              <p className="mt-1 text-[12px] text-[#d9383a]">{errors.duration}</p>
            )}

            <div className="mt-2.5 flex max-w-[500px] items-start gap-2 rounded-[8px] border border-[var(--border-warning)] bg-[var(--bg-warning-banner)] px-3 py-2 text-[12px] text-[var(--text-body)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d9822b]" />
              <span>
                Scheduled meetings are stored in UTC on the FastAPI/SQLite backend and receive a unique 10-digit Meeting ID.
              </span>
            </div>
          </div>
        </div>

        {/* Time Zone */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <label
            htmlFor="schedule-tz"
            className="pt-2 text-[13px] font-medium text-[var(--text-body)]"
          >
            Time Zone
          </label>
          <div className="space-y-2.5">
            <select
              id="schedule-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="h-[36px] w-full max-w-[420px] rounded-[8px] border border-[var(--border-input)] bg-white px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--zoom-blue-brand)]"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.label} value={tz.label}>
                  {tz.label}
                </option>
              ))}
            </select>

            <label className="flex cursor-not-allowed items-center gap-2 text-[12px] text-[var(--text-muted)]">
              <input type="checkbox" disabled className="h-4 w-4 rounded border-[var(--border-input)]" />
              <span>Recurring meeting (unsupported in assignment scope)</span>
            </label>
          </div>
        </div>

        {/* Meeting ID */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-center">
          <span className="text-[13px] font-medium text-[var(--text-body)]">Meeting ID</span>
          <div className="flex flex-wrap items-center gap-5 text-[13px] text-[var(--text-body)]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="meetingIdMode"
                checked
                readOnly
                className="accent-[var(--zoom-blue-primary)]"
              />
              <span>Generate Automatically (Unique 10-digit ID)</span>
            </label>
            <label
              className="flex cursor-not-allowed items-center gap-2 text-[var(--text-muted)]"
              title="Disabled so every scheduled meeting has a unique server-generated Meeting ID"
            >
              <input type="radio" name="meetingIdMode" disabled />
              <span>Personal Meeting ID (Disabled)</span>
            </label>
          </div>
        </div>

        {/* Security (clearly disabled as non-enforced) */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <span className="pt-1 text-[13px] font-medium text-[var(--text-body)]">Security</span>
          <div className="space-y-2.5 text-[13px] text-[var(--text-muted)]">
            <label className="flex cursor-not-allowed items-center gap-2">
              <input type="checkbox" disabled className="h-4 w-4 rounded" />
              <span>Passcode (unsupported in assignment scope)</span>
            </label>
            <label className="flex cursor-not-allowed items-center gap-2">
              <input type="checkbox" disabled className="h-4 w-4 rounded" />
              <span>Waiting Room (unsupported in assignment scope)</span>
            </label>
          </div>
        </div>

        {/* Video */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <span className="pt-1 text-[13px] font-medium text-[var(--text-body)]">Video</span>
          <div className="space-y-2 text-[13px] text-[var(--text-body)]">
            <div className="flex items-center gap-6">
              <span className="w-[76px] text-[var(--text-muted)]">Host</span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="hostVideo"
                  checked={hostVideoOn}
                  onChange={() => setHostVideoOn(true)}
                  className="accent-[var(--zoom-blue-primary)]"
                />
                <span>on</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="hostVideo"
                  checked={!hostVideoOn}
                  onChange={() => setHostVideoOn(false)}
                  className="accent-[var(--zoom-blue-primary)]"
                />
                <span>off</span>
              </label>
            </div>

            <div className="flex items-center gap-6">
              <span className="w-[76px] text-[var(--text-muted)]">Participant</span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="participantVideo"
                  checked={participantVideoOn}
                  onChange={() => setParticipantVideoOn(true)}
                  className="accent-[var(--zoom-blue-primary)]"
                />
                <span>on</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="participantVideo"
                  checked={!participantVideoOn}
                  onChange={() => setParticipantVideoOn(false)}
                  className="accent-[var(--zoom-blue-primary)]"
                />
                <span>off</span>
              </label>
            </div>
          </div>
        </div>

        {/* Options Disclosure */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-start">
          <span className="text-[13px] font-medium text-[var(--text-body)]">Options</span>
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
            >
              <span>{showAdvanced ? "Hide" : "Show"}</span>
              {showAdvanced ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showAdvanced && (
              <div className="mt-2 space-y-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-rail)] p-3 text-[12px] text-[var(--text-muted)]">
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    Scheduled meetings persist in SQLite and appear across all sessions.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Save / Cancel */}
        <div className="flex items-center gap-3 pt-4 sm:pl-[150px]">
          <button
            type="submit"
            disabled={saving}
            className="h-[36px] rounded-[8px] bg-[#0B6FE9] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="h-[36px] rounded-[8px] border border-[var(--border-default)] bg-white px-5 text-[13px] font-medium text-[var(--text-body)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
