"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { validateMeetingCode } from "@/lib/api";

export default function JoinByInviteLinkPage() {
  const params = useParams();
  const router = useRouter();
  const [status, setStatus] = useState("checking"); // checking | error
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
    validateMeetingCode(rawId).then((res) => {
      if (!active) return;
      if (res.valid) {
        router.replace(`/meeting/${res.meeting.meeting_code}/prejoin`);
      } else {
        setStatus("error");
        setErrorMessage(res.message);
      }
    });
    return () => {
      active = false;
    };
  }, [params, router]);

  if (status === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-[14px] text-[var(--text-muted)]">
        Validating meeting invitation...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white p-6">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--zoom-blue-primary)] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <h1 className="text-[20px] font-bold text-[var(--text-heading-dark)]">
          {errorMessage || "This meeting link is invalid"}
        </h1>
        <p className="mt-2 max-w-[400px] text-[13px] text-[var(--text-muted)]">
          Verify the Meeting ID or request a new invitation link from the host.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/join"
            className="inline-flex h-[36px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--zoom-blue-hover)]"
          >
            Enter another ID
          </Link>
          <Link
            href="/"
            className="inline-flex h-[36px] items-center rounded-[8px] bg-[var(--zoom-blue-tint-btn)] px-4 text-[13px] font-semibold text-[var(--zoom-blue-primary)] hover:bg-[#dceafb]"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
