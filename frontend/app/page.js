"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ClockHero } from "@/components/dashboard/ClockHero";
import { QuickActionGrid } from "@/components/dashboard/QuickActionGrid";
import { WorkspaceFeatureChips } from "@/components/dashboard/WorkspaceFeatureChips";
import { AgendaCard } from "@/components/dashboard/AgendaCard";
import { JoinMeetingModal } from "@/components/meeting/JoinMeetingModal";
import { InviteDialog } from "@/components/meeting/InviteDialog";
import {
  createInstantMeeting,
  fetchCurrentUser,
  getMeetings,
  startMeetingByCode,
} from "@/lib/api";
import { useToast } from "@/hooks/useToast";

export default function HomeDashboardPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [creatingInstant, setCreatingInstant] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteMeeting, setInviteMeeting] = useState(null);

  const instantLockRef = useRef(false);

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setLoadError("");
    try {
      const [list] = await Promise.all([
        getMeetings({ signal }),
        fetchCurrentUser().catch(() => null),
      ]);
      if (!signal?.aborted) {
        setMeetings(list);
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
      fetchCurrentUser().catch(() => null),
    ])
      .then(([list]) => {
        if (!controller.signal.aborted) {
          setMeetings(list);
          setLoadError("");
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(err?.message || "Unable to load meetings from backend.");
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const handleNewMeeting = async ({ startWithVideo }) => {
    if (instantLockRef.current) return;
    instantLockRef.current = true;
    setCreatingInstant(true);
    try {
      const meeting = await createInstantMeeting({ startWithVideo });
      router.push(
        `/meeting/${meeting.meeting_code}/prejoin?video=${startWithVideo ? "1" : "0"}`
      );
    } catch (err) {
      showToast(err?.message || "Failed to create instant meeting.", {
        type: "error",
      });
      setCreatingInstant(false);
      instantLockRef.current = false;
    }
  };

  const handleStartMeeting = async (meeting) => {
    try {
      if (meeting.status === "scheduled" && meeting.has_host_control) {
        await startMeetingByCode(meeting.meeting_code);
      }
      router.push(`/meeting/${meeting.meeting_code}/prejoin`);
    } catch (err) {
      showToast(err?.message || "Unable to start meeting.", { type: "error" });
    }
  };

  return (
    <AppShell activeRail="home">
      <div className="mx-auto flex w-full max-w-[780px] flex-col items-center px-4 pb-8 pt-7 sm:pt-9">
        <ClockHero />

        <QuickActionGrid
          onNewMeeting={handleNewMeeting}
          onOpenJoin={() => setJoinOpen(true)}
          onOpenSchedule={() => router.push("/schedule")}
          creatingInstant={creatingInstant}
        />

        <WorkspaceFeatureChips />

        <AgendaCard
          meetings={meetings}
          loading={loading}
          error={loadError}
          onRetry={() => loadDashboard()}
          onStartMeeting={handleStartMeeting}
          onCopyInvite={(m) => setInviteMeeting(m)}
          onScheduleClick={() => router.push("/schedule")}
        />
      </div>

      <JoinMeetingModal isOpen={joinOpen} onClose={() => setJoinOpen(false)} />

      <InviteDialog
        isOpen={Boolean(inviteMeeting)}
        onClose={() => setInviteMeeting(null)}
        meeting={inviteMeeting}
      />
    </AppShell>
  );
}
