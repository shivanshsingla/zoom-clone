"use client";

import { Copy, Pencil, Play, Trash2, Clock, Users } from "lucide-react";
import {
  formatDateTimeShort,
  formatMeetingCode,
  formatTimeRange,
} from "@/lib/meetingUtils";

export function MeetingCard({
  meeting,
  variant = "upcoming",
  compact = false,
  busy = false,
  onStart,
  onEdit,
  onCopyInvite,
  onDelete,
}) {
  const isEnded = variant === "recent" || meeting.status === "ended";
  const isLive = meeting.status === "active";
  const isScheduled = meeting.status === "scheduled";
  const canHostControl = Boolean(meeting.has_host_control);
  const canJoinOrStart = isLive || (isScheduled && canHostControl);

  return (
    <div
      className={`group flex flex-col justify-between gap-3 rounded-[10px] border border-[var(--border-default)] bg-white transition-colors hover:border-[#cfd6df] hover:bg-[var(--bg-surface-hover)] sm:flex-row sm:items-center ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
            {meeting.title}
          </h3>
          {isLive && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e9f7ee] px-2 py-0.5 text-[11px] font-semibold text-[#1f8b4d]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#23a55a]" />
              Live
            </span>
          )}
          {isScheduled && !canHostControl && (
            <span
              className="inline-flex items-center rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
              title="Seeded read-only example — schedule or start a new meeting to host"
            >
              Sample
            </span>
          )}
          {isEnded && (
            <span className="inline-flex items-center rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              Ended
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {compact
              ? formatTimeRange(meeting.scheduled_start, meeting.duration_minutes)
              : `${formatDateTimeShort(meeting.scheduled_start)} (${meeting.duration_minutes} min)`}
          </span>
          <span>ID: {formatMeetingCode(meeting.meeting_code)}</span>
          {isEnded && meeting.participant_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {meeting.participant_count} participants
            </span>
          )}
        </div>

        {!compact && meeting.description && (
          <p className="mt-1.5 line-clamp-1 text-[12px] text-[var(--text-muted)]">
            {meeting.description}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!isEnded && canJoinOrStart && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStart?.(meeting)}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{isLive ? "Join" : "Start"}</span>
          </button>
        )}

        {!isEnded && !canJoinOrStart && (
          <span
            className="inline-flex h-[32px] items-center rounded-[8px] bg-[var(--bg-surface-subtle)] px-3 text-[11px] font-medium text-[var(--text-muted)]"
            title="Seeded sample meeting is read-only without host credential"
          >
            Read-only
          </span>
        )}

        <button
          type="button"
          onClick={() => onCopyInvite?.(meeting)}
          className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-white px-3 text-[12px] font-medium text-[var(--text-body)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          title="Copy invitation link"
        >
          <Copy className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span>{compact ? "Invite" : "Copy Invitation"}</span>
        </button>

        {onEdit && isScheduled && canHostControl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(meeting)}
            aria-label={`Edit ${meeting.title}`}
            title="Edit meeting"
            className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}

        {onDelete && !isEnded && canHostControl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(meeting)}
            aria-label={`Delete ${meeting.title}`}
            title={isLive ? "Cancel active meeting" : "Delete meeting"}
            className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors hover:bg-[#fdecec] hover:text-[#d9383a] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
