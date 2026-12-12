"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Video, Calendar, ArrowRight } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { getMeetings } from "@/lib/api";
import { formatDateTimeShort, formatMeetingCode } from "@/lib/meetingUtils";

export function SearchCommandModal({ isOpen, onClose }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    getMeetings({ signal: controller.signal })
      .then((items) => {
        setError("");
        setMeetings(items);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err?.message || "Unable to load meetings.");
        }
      });
    return () => controller.abort();
  }, [isOpen]);

  const handleClose = () => {
    setQuery("");
    setError("");
    onClose();
  };

  const trimmed = query.trim().toLowerCase();
  const filtered = meetings.filter(
    (m) =>
      !trimmed ||
      m.title.toLowerCase().includes(trimmed) ||
      m.meeting_code.includes(trimmed.replace(/\s+/g, ""))
  );

  const numericCandidate = query.replace(/\D/g, "");
  const canQuickJoin = numericCandidate.length >= 9 && numericCandidate.length <= 11;

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Search Meetings" maxWidth="max-w-[500px]">
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by meeting title or enter Meeting ID..."
            className="h-[40px] w-full rounded-[8px] border border-[var(--border-input)] bg-white pl-9 pr-3 text-[14px] text-[var(--text-body)] outline-none focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
          />
        </div>

        {canQuickJoin && (
          <button
            type="button"
            onClick={() => {
              onClose();
              router.push(`/join/${numericCandidate}`);
            }}
            className="flex w-full items-center justify-between rounded-[10px] border border-[#d3e3fd] bg-[var(--bg-info-banner)] px-3.5 py-2.5 text-left text-[13px] font-medium text-[var(--zoom-blue-primary)] hover:bg-[#dceafb]"
          >
            <span className="flex items-center gap-2">
              <Video className="h-4 w-4" />
              Join meeting ID {formatMeetingCode(numericCandidate)}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}

        <div className="max-h-[280px] space-y-1.5 overflow-y-auto">
          {error ? (
            <p className="py-6 text-center text-[13px] text-[#d9383a]">{error}</p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
              No matching meetings found.
            </p>
          ) : (
            filtered.slice(0, 8).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onClose();
                  if (m.status === "ended") {
                    router.push("/meetings?tab=recent");
                  } else {
                    router.push(`/meeting/${m.meeting_code}/prejoin`);
                  }
                }}
                className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-subtle)]"
              >
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                    {m.title}
                  </div>
                  <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
                    <Calendar className="h-3 w-3" />
                    <span>{formatDateTimeShort(m.scheduled_start)}</span>
                    <span>•</span>
                    <span>ID: {formatMeetingCode(m.meeting_code)}</span>
                  </div>
                </div>
                <span
                  className={`ml-3 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    m.status === "ended"
                      ? "bg-[#eff1f3] text-[var(--text-muted)]"
                      : "bg-[var(--bg-info-banner)] text-[var(--zoom-blue-primary)]"
                  }`}
                >
                  {m.status === "ended" ? "Recent" : "Join"}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
