"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Settings, User, CheckCircle2 } from "lucide-react";
import { getInitials } from "@/lib/meetingUtils";

export function ProfileMenuPopover({ isOpen, onClose, user }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={ref}
      className="fixed right-4 top-[54px] z-50 w-[280px] rounded-[14px] border border-[var(--border-default)] bg-white p-4 shadow-[var(--shadow-modal)]"
      role="menu"
    >
      <div className="flex items-center gap-3 border-b border-[var(--border-default)] pb-3">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e05252] text-[14px] font-semibold text-white">
          {getInitials(user?.name)}
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#23a55a]" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
            {user?.name || "Alex Morgan"}
          </div>
          <div className="truncate text-[12px] text-[var(--text-muted)]">
            {user?.email || "alex.morgan@example.com"}
          </div>
        </div>
      </div>

      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--text-body)]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#23a55a]" />
            Available
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">Default user</span>
        </div>

        <Link
          href="/settings"
          onClick={onClose}
          className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
        >
          <User className="h-4 w-4 text-[var(--text-muted)]" />
          <span>Profile Placeholder</span>
        </Link>

        <Link
          href="/settings"
          onClick={onClose}
          className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
        >
          <Settings className="h-4 w-4 text-[var(--text-muted)]" />
          <span>Settings</span>
        </Link>
      </div>
    </div>
  );
}
