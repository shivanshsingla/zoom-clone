"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { VideoPreviewStage } from "@/components/meeting/VideoPreviewStage";
import { PreJoinForm } from "@/components/meeting/PreJoinForm";
import { ZoomWordmark } from "@/components/ui/ZoomLogo";
import { useMediaDevices } from "@/hooks/useMediaDevices";
import {
  getStoredUser,
  joinMeetingByCode,
  startMeetingByCode,
  updateStoredUser,
  validateMeetingCode,
} from "@/lib/api";
import { saveParticipantSession } from "@/lib/credentials";

function PreJoinContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const rawCode = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const videoParam = searchParams.get("video");

  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [validationError, setValidationError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [initialName] = useState(() => {
    if (typeof window !== "undefined") {
      return (
        window.localStorage.getItem("zoom_clone_remembered_name") ||
        getStoredUser().name
      );
    }
    return "Alex Morgan";
  });

  const user = getStoredUser();
  const defaultVideo =
    videoParam === "0" ? false : videoParam === "1" ? true : user.default_video_on;

  const media = useMediaDevices({
    initialAudioOn: user.default_audio_on,
    initialVideoOn: defaultVideo,
    autoRequest: true,
  });

  useEffect(() => {
    let active = true;
    validateMeetingCode(rawCode).then((res) => {
      if (!active) return;
      if (!res.valid) {
        setValidationError(res.message);
      } else {
        setMeeting(res.meeting);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [rawCode]);

  const handleJoin = async ({ displayName, rememberName }) => {
    if (!meeting || submitting) return;
    setSubmitting(true);
    setJoinError("");

    try {
      if (rememberName && typeof window !== "undefined") {
        window.localStorage.setItem("zoom_clone_remembered_name", displayName);
        updateStoredUser({ name: displayName });
      }

      // If this browser is the authorized host of a scheduled meeting not started yet, start it first
      if (meeting.backend_status === "scheduled" && meeting.has_host_control) {
        await startMeetingByCode(meeting.meeting_code);
      }

      const joined = await joinMeetingByCode(meeting.meeting_code, { displayName });

      saveParticipantSession(meeting.meeting_code, {
        participant_id: joined.participant.id,
        display_name: joined.participant.display_name,
        role: joined.participant.role,
        admitted: joined.admitted !== false,
        session_token: joined.session_token,
        audioOn: media.audioOn,
        videoOn: media.videoOn,
      });

      media.stopAllTracks();
      router.push(`/meeting/${meeting.meeting_code}`);
    } catch (err) {
      setJoinError(err?.message || "Unable to join this meeting.");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-[14px] text-[var(--text-muted)]">
        Preparing audio and video preview...
      </div>
    );
  }

  if (validationError) {
    return (
      <div className="flex min-h-screen flex-col bg-white p-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <h1 className="text-[20px] font-bold text-[var(--text-heading-dark)]">
            {validationError}
          </h1>
          <Link
            href="/"
            className="mt-5 inline-flex h-[38px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex h-[56px] items-center justify-between px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
        <ZoomWordmark className="h-[18px] w-auto" />
        <div className="w-12" />
      </header>

      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col items-center justify-center gap-10 px-6 pb-12 pt-4 lg:flex-row lg:items-center lg:gap-12">
        <div className="w-full max-w-[590px] flex-1">
          <VideoPreviewStage
            stream={media.stream}
            audioOn={media.audioOn}
            videoOn={media.videoOn}
            permissionState={media.permissionState}
            permissionError={media.permissionError}
            audioDevices={media.audioDevices}
            videoDevices={media.videoDevices}
            selectedAudioId={media.selectedAudioId}
            selectedVideoId={media.selectedVideoId}
            onToggleAudio={media.toggleAudio}
            onToggleVideo={media.toggleVideo}
            onSelectAudio={media.switchAudioDevice}
            onSelectVideo={media.switchVideoDevice}
          />
        </div>

        <div className="flex w-full max-w-[360px] shrink-0 justify-center">
          <PreJoinForm
            meeting={meeting}
            initialName={initialName}
            submitting={submitting}
            serverError={joinError}
            onJoin={handleJoin}
          />
        </div>
      </main>
    </div>
  );
}

export default function PreJoinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-[14px] text-[var(--text-muted)]">
          Loading pre-join screen...
        </div>
      }
    >
      <PreJoinContent />
    </Suspense>
  );
}
