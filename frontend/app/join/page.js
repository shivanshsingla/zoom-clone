"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { ZoomWordmark } from "@/components/ui/ZoomLogo";
import { validateMeetingCode } from "@/lib/api";
import { extractMeetingCode, formatMeetingInputOnType } from "@/lib/meetingUtils";

export default function JoinStandalonePage() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const trimmed = input.trim();
  const isDisabled = !trimmed || submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!trimmed) return;
    setSubmitting(true);
    setError("");

    const code = extractMeetingCode(trimmed);
    const result = await validateMeetingCode(code);

    if (!result.valid) {
      setError(result.message);
      setSubmitting(false);
      return;
    }

    router.push(`/meeting/${result.meeting.meeting_code}/prejoin`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Header matching zoom-us-join.png */}
      <header className="flex h-[64px] items-center justify-between border-b border-[var(--border-default)] px-6 sm:px-10">
        <Link href="/" className="focus:outline-none">
          <ZoomWordmark className="h-[22px] w-auto" />
        </Link>

        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex h-[36px] items-center rounded-full border border-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[var(--bg-info-banner)]"
          >
            Dashboard
          </Link>
          <Link
            href="/schedule"
            className="inline-flex h-[36px] items-center rounded-full bg-[var(--zoom-blue-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
          >
            Schedule
          </Link>
        </div>
      </header>

      {/* Main Centered Form */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-[360px]">
          <h1 className="text-center text-[26px] font-bold text-[var(--text-primary)]">
            Join Meeting
          </h1>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div>
              <label
                htmlFor="standalone-join-id"
                className="block text-[13px] font-medium text-[var(--text-body)]"
              >
                Meeting ID or Personal Link Name
              </label>
              <input
                id="standalone-join-id"
                type="text"
                autoFocus
                value={input}
                onChange={(e) => {
                  setError("");
                  setInput(formatMeetingInputOnType(e.target.value));
                }}
                placeholder="Enter Meeting ID or Personal Link Name"
                className={`mt-2 h-[42px] w-full rounded-[8px] border px-3 text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-subtle)] ${
                  error
                    ? "border-[#d9383a]"
                    : "border-[var(--border-input)] focus:border-[var(--zoom-blue-brand)] focus:ring-2 focus:ring-[#0b5cff]/15"
                }`}
              />

              {error && (
                <div className="mt-2 flex items-start gap-1.5 text-[12px] text-[#d9383a]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
              By clicking &quot;Join&quot;, you confirm this is an independent assignment prototype for local/demo video meetings.
            </p>

            <button
              type="submit"
              disabled={isDisabled}
              className={`h-[42px] w-full rounded-[8px] text-[14px] font-semibold transition-colors ${
                isDisabled
                  ? "cursor-not-allowed bg-[var(--bg-surface-subtle)] text-[#a3aab2]"
                  : "bg-[var(--zoom-blue-primary)] text-white hover:bg-[var(--zoom-blue-hover)]"
              }`}
            >
              {submitting ? "Validating..." : "Join"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
