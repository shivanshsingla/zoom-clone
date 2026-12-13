"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Calendar as CalendarIcon, Plus, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MeetingCard } from "@/components/dashboard/MeetingCard";
import { WorkplaceCalendar } from "@/components/calendar/WorkplaceCalendar";
import { InviteDialog } from "@/components/meeting/InviteDialog";
import { Modal } from "@/components/ui/Modal";
import { EmptyAgendaIllustration } from "@/components/ui/ZoomLogo";
import {
  deleteMeetingByCode,
  fetchCurrentUser,
  getCalendarBannerDismissed,
  getMeetings,
  getStoredUser,
  startMeetingByCode,
  updateScheduledMeeting,
} from "@/lib/api";
import { useToast } from "@/hooks/useToast";

function MeetingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const rawTab = searchParams.get("tab");
  const isListView = rawTab === "upcoming" || rawTab === "recent";
  const tab = rawTab === "recent" ? "recent" : "upcoming";
  const initialDateStr = searchParams.get("date") || "";

  const [meetings, setMeetings] = useState([]);
  const [user, setUser] = useState({
    id: 1,
    name: "Alex Morgan",
    email: "alex.morgan@example.com",
  });
  const [loading, setLoading] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busyCode, setBusyCode] = useState("");
  const [inviteMeeting, setInviteMeeting] = useState(null);
  const [editMeeting, setEditMeeting] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDuration, setEditDuration] = useState(40);
  const [editSaving, setEditSaving] = useState(false);

  const loadMeetings = useCallback(async (signal) => {
    setLoading(true);
    setLoadError("");
    try {
      const all = await getMeetings({ signal });
      if (!signal?.aborted) {
        setMeetings(all);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setLoadError(err?.message || "Unable to load meetings from backend.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getMeetings({ signal: controller.signal }),
      fetchCurrentUser({ signal: controller.signal }).catch(() => null),
    ])
      .then(([all, u]) => {
        if (!controller.signal.aborted) {
          setMeetings(all);
          if (u) setUser(u);
          setBannerDismissed(getCalendarBannerDismissed());
          setLoadError("");
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setBannerDismissed(getCalendarBannerDismissed());
          setLoadError(err?.message || "Unable to load meetings from backend.");
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const upcoming = meetings
    .filter((m) => m.status === "scheduled" || m.status === "active")
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));

  const recent = meetings
    .filter((m) => m.status === "ended")
    .sort(
      (a, b) =>
        new Date(b.ended_at || b.scheduled_start) -
        new Date(a.ended_at || a.scheduled_start)
    );

  const activeList = tab === "upcoming" ? upcoming : recent;

  const handleStart = async (meeting) => {
    setBusyCode(meeting.meeting_code);
    try {
      if (meeting.status === "scheduled" && meeting.has_host_control) {
        await startMeetingByCode(meeting.meeting_code);
      }
      router.push(`/meeting/${meeting.meeting_code}/prejoin`);
    } catch (err) {
      showToast(err?.message || "Unable to start meeting.", { type: "error" });
      setBusyCode("");
    }
  };

  const handleDelete = async (meeting) => {
    setBusyCode(meeting.meeting_code);
    try {
      await deleteMeetingByCode(meeting.meeting_code);
      await loadMeetings();
      showToast(
        meeting.status === "active"
          ? `Cancelled "${meeting.title}"`
          : `Deleted "${meeting.title}"`,
        { type: "info" }
      );
    } catch (err) {
      showToast(err?.message || "Unable to delete meeting.", { type: "error" });
    } finally {
      setBusyCode("");
    }
  };

  const openEditModal = (meeting) => {
    setEditMeeting(meeting);
    setEditTitle(meeting.title);
    setEditDescription(meeting.description || "");
    setEditDuration(meeting.duration_minutes || 40);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editMeeting || !editTitle.trim()) return;
    setEditSaving(true);
    try {
      await updateScheduledMeeting(editMeeting.meeting_code, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        duration_minutes: Number(editDuration) || 40,
      });
      setEditMeeting(null);
      await loadMeetings();
      showToast("Meeting updated", { type: "success" });
    } catch (err) {
      showToast(err?.message || "Failed to update meeting.", { type: "error" });
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <>
      {!isListView ? (
        <WorkplaceCalendar
          key={`${bannerDismissed ? "dismissed" : "visible"}:${initialDateStr || "default"}`}
          user={user}
          meetings={meetings}
          loading={loading}
          loadError={loadError}
          initialDateStr={initialDateStr}
          initialBannerDismissed={bannerDismissed}
          busyCode={busyCode}
          onRefresh={() => loadMeetings()}
          onStartMeeting={handleStart}
          onEditMeeting={openEditModal}
          onCopyInvite={(item) => setInviteMeeting(item)}
          onDeleteMeeting={handleDelete}
          onOpenListTab={(targetTab) => router.push(`/meetings?tab=${targetTab}`)}
        />
      ) : (
        <div className="mx-auto max-w-[920px] px-4 py-7 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-bold text-[var(--text-heading-dark)]">
                Meetings
              </h1>
              <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                Manage scheduled upcoming meetings and review completed sessions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => router.push("/meetings")}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-white px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-[var(--zoom-blue-primary)]" />
                <span>Calendar View</span>
              </button>

              <button
                type="button"
                onClick={() => loadMeetings()}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-white px-3 text-[12px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                title="Refresh meetings"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>

              <Link
                href="/schedule?from=list"
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
              >
                <Plus className="h-4 w-4" />
                <span>Schedule a Meeting</span>
              </Link>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-6 flex items-center gap-6 border-b border-[var(--border-default)]">
            <button
              type="button"
              onClick={() => router.replace("/meetings?tab=upcoming")}
              className={`border-b-2 pb-2.5 text-[14px] font-semibold transition-colors ${
                tab === "upcoming"
                  ? "border-[var(--zoom-blue-primary)] text-[var(--zoom-blue-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Upcoming ({upcoming.length})
            </button>

            <button
              type="button"
              onClick={() => router.replace("/meetings?tab=recent")}
              className={`border-b-2 pb-2.5 text-[14px] font-semibold transition-colors ${
                tab === "recent"
                  ? "border-[var(--zoom-blue-primary)] text-[var(--zoom-blue-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Previous / Recent ({recent.length})
            </button>
          </div>

          {/* List / Loading / Error / Empty State */}
          <div className="mt-5">
            {loading ? (
              <div className="flex flex-col items-center justify-center rounded-[12px] border border-[var(--border-default)] bg-white py-14 text-[13px] text-[var(--text-muted)]">
                <RefreshCw className="mb-2 h-5 w-5 animate-spin text-[var(--zoom-blue-primary)]" />
                <span>Loading meetings...</span>
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center rounded-[12px] border border-[var(--border-default)] bg-white py-12 text-center">
                <AlertCircle className="h-6 w-6 text-[#d9383a]" />
                <p className="mt-2 text-[14px] font-medium text-[var(--text-primary)]">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={() => loadMeetings()}
                  className="mt-4 inline-flex h-[34px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-4 text-[13px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[#dceafb]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : activeList.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[12px] border border-[var(--border-default)] bg-white py-14 text-center">
                <EmptyAgendaIllustration />
                <h2 className="mt-3 text-[15px] font-semibold text-[var(--text-primary)]">
                  {tab === "upcoming"
                    ? "No upcoming meetings scheduled"
                    : "No recent meetings found"}
                </h2>
                <p className="mt-1 max-w-[360px] text-[13px] text-[var(--text-muted)]">
                  {tab === "upcoming"
                    ? "Schedule a new meeting or start an instant meeting from the Home dashboard."
                    : "Completed meetings will appear here once ended."}
                </p>
                {tab === "upcoming" && (
                  <Link
                    href="/schedule?from=list"
                    className="mt-4 inline-flex h-[36px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
                  >
                    Schedule a Meeting
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {activeList.map((m) => (
                  <MeetingCard
                    key={m.id}
                    meeting={m}
                    variant={tab}
                    busy={busyCode === m.meeting_code}
                    onStart={handleStart}
                    onEdit={openEditModal}
                    onCopyInvite={(item) => setInviteMeeting(item)}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <InviteDialog
        isOpen={Boolean(inviteMeeting)}
        onClose={() => setInviteMeeting(null)}
        meeting={inviteMeeting}
      />

      <Modal
        isOpen={Boolean(editMeeting)}
        onClose={() => setEditMeeting(null)}
        title="Edit Scheduled Meeting"
        maxWidth="max-w-[440px]"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label
              htmlFor="edit-meeting-title"
              className="block text-[13px] font-medium text-[var(--text-body)]"
            >
              Topic
            </label>
            <input
              id="edit-meeting-title"
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="mt-1.5 h-[38px] w-full rounded-[8px] border border-[var(--border-input)] px-3 text-[13px] outline-none focus:border-[var(--zoom-blue-brand)]"
            />
          </div>
          <div>
            <label
              htmlFor="edit-meeting-desc"
              className="block text-[13px] font-medium text-[var(--text-body)]"
            >
              Description
            </label>
            <textarea
              id="edit-meeting-desc"
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="mt-1.5 w-full rounded-[8px] border border-[var(--border-input)] p-2.5 text-[13px] outline-none focus:border-[var(--zoom-blue-brand)]"
            />
          </div>
          <div>
            <label
              htmlFor="edit-meeting-duration"
              className="block text-[13px] font-medium text-[var(--text-body)]"
            >
              Duration (minutes)
            </label>
            <input
              id="edit-meeting-duration"
              type="number"
              min={1}
              max={480}
              value={editDuration}
              onChange={(e) => setEditDuration(Number(e.target.value))}
              className="mt-1.5 h-[38px] w-[140px] rounded-[8px] border border-[var(--border-input)] px-3 text-[13px] outline-none focus:border-[var(--zoom-blue-brand)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditMeeting(null)}
              className="h-[36px] rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-4 text-[13px] font-semibold text-[var(--zoom-blue-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSaving || !editTitle.trim()}
              className="h-[36px] rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)] disabled:opacity-60"
            >
              {editSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export default function MeetingsPage() {
  return (
    <AppShell activeRail="meetings">
      <Suspense
        fallback={
          <div className="p-8 text-center text-[13px] text-[var(--text-muted)]">
            Loading meetings...
          </div>
        }
      >
        <MeetingsContent />
      </Suspense>
    </AppShell>
  );
}
