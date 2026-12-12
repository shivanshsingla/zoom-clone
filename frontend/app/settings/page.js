"use client";

import { useEffect, useState } from "react";
import { Check, Video, Mic, User, Shield } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { fetchCurrentUser, getStoredUser, updateStoredUser } from "@/lib/api";
import { getInitials } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

export default function SettingsPlaceholderPage() {
  const { showToast } = useToast();
  const [user, setUser] = useState(() => getStoredUser());
  const [name, setName] = useState(user.name);
  const [defaultAudio, setDefaultAudio] = useState(user.default_audio_on);
  const [defaultVideo, setDefaultVideo] = useState(user.default_video_on);

  useEffect(() => {
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => {});
  }, []);

  const handleSave = (e) => {
    e.preventDefault();
    const updated = updateStoredUser({
      name: name.trim() || "Alex Morgan",
      default_audio_on: defaultAudio,
      default_video_on: defaultVideo,
    });
    setUser(updated);
    showToast("Preferences saved locally", { type: "success" });
  };

  return (
    <AppShell activeRail="settings">
      <div className="mx-auto max-w-[720px] px-4 py-8 sm:px-8">
        <h1 className="text-[22px] font-bold text-[var(--text-heading-dark)]">
          Profile &amp; Settings
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">
          Default user profile placeholder and local audio/video preferences (no authentication required).
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-6">
          {/* Profile Placeholder Card */}
          <div className="rounded-[12px] border border-[var(--border-default)] bg-white p-5">
            <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e05252] text-[16px] font-semibold text-white">
                {getInitials(name)}
              </div>
              <div>
                <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
                  <span>{name || "Alex Morgan"}</span>
                  <span className="rounded bg-[var(--bg-info-banner)] px-2 py-0.5 text-[11px] font-medium text-[var(--zoom-blue-primary)]">
                    Default User
                  </span>
                </div>
                <div className="text-[12px] text-[var(--text-muted)]">
                  {user.email} • Unique 10-digit Meeting IDs generated per meeting
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="settings-display-name"
                  className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-body)]"
                >
                  <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Default Display Name</span>
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 h-[38px] w-full max-w-[360px] rounded-[8px] border border-[var(--border-input)] px-3 text-[13px] outline-none focus:border-[var(--zoom-blue-brand)]"
                />
              </div>
            </div>
          </div>

          {/* Media Defaults Card */}
          <div className="rounded-[12px] border border-[var(--border-default)] bg-white p-5">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Audio &amp; Video Defaults
            </h2>
            <div className="mt-4 space-y-3 text-[13px]">
              <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-[var(--border-default)] p-3 hover:bg-[var(--bg-surface-hover)]">
                <span className="flex items-center gap-2.5 text-[var(--text-body)]">
                  <Mic className="h-4 w-4 text-[var(--zoom-blue-primary)]" />
                  <span>Turn on microphone automatically when joining</span>
                </span>
                <input
                  type="checkbox"
                  checked={defaultAudio}
                  onChange={(e) => setDefaultAudio(e.target.checked)}
                  className="h-4 w-4 accent-[var(--zoom-blue-primary)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-[var(--border-default)] p-3 hover:bg-[var(--bg-surface-hover)]">
                <span className="flex items-center gap-2.5 text-[var(--text-body)]">
                  <Video className="h-4 w-4 text-[var(--zoom-blue-primary)]" />
                  <span>Turn on camera automatically when joining</span>
                </span>
                <input
                  type="checkbox"
                  checked={defaultVideo}
                  onChange={(e) => setDefaultVideo(e.target.checked)}
                  className="h-4 w-4 accent-[var(--zoom-blue-primary)]"
                />
              </label>
            </div>
          </div>

          {/* Placeholder Security Section */}
          <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-rail)] p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)]">
              <Shield className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Account &amp; Security (Placeholder)</span>
            </div>
            <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">
              Authentication, SSO, and enterprise security policies are omitted per assignment scope. Host permissions use server-issued opaque tokens.
            </p>
          </div>

          <div>
            <button
              type="submit"
              className="inline-flex h-[38px] items-center gap-1.5 rounded-[8px] bg-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
            >
              <Check className="h-4 w-4" />
              <span>Save Preferences</span>
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
