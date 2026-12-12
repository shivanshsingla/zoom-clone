"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Search,
} from "lucide-react";
import { ZoomWordmark } from "@/components/ui/ZoomLogo";
import { getInitials } from "@/lib/meetingUtils";
import { useToast } from "@/hooks/useToast";

export function TopBar({
  user,
  onOpenSearch,
  onToggleProfile,
  profileOpen,
}) {
  const router = useRouter();
  const { showToast } = useToast();

  return (
    <header className="sticky top-0 z-30 flex h-[56px] w-full items-center justify-between bg-[var(--bg-rail)] px-4">
      {/* Left Brand + Primary Nav */}
      <div className="flex items-center gap-5">
        <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
          <ZoomWordmark className="h-[19px] w-auto" />
          <span className="hidden h-4 w-[1px] bg-[#d4d7dd] sm:inline-block" aria-hidden="true" />
          <span className="hidden text-[17px] font-semibold tracking-tight text-[var(--text-primary)] sm:inline">
            Workplace
          </span>
        </Link>

        <nav className="hidden items-center gap-4 lg:flex xl:gap-5" aria-label="Primary links">
          <button
            type="button"
            onClick={() =>
              showToast("Product catalog placeholder — core conferencing features are active.", {
                type: "info",
              })
            }
            className="flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-[var(--text-body)] hover:text-[var(--zoom-blue-primary)]"
          >
            <span>Discover products</span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </button>
          <button
            type="button"
            onClick={() =>
              showToast("Pricing placeholder — all assignment features are unlocked locally.", {
                type: "info",
              })
            }
            className="whitespace-nowrap text-[13px] font-medium text-[var(--text-body)] hover:text-[var(--zoom-blue-primary)]"
          >
            Pricing
          </button>
        </nav>
      </div>

      {/* Center History Controls + Search Pill */}
      <div className="flex items-center gap-2.5">
        <div className="hidden items-center gap-1 md:flex">
          <button
            type="button"
            onClick={() => router.back()}
            title="Back"
            aria-label="Go back"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-body)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => router.forward()}
            title="Forward"
            aria-label="Go forward"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-body)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => router.push("/meetings?tab=recent")}
            title="Recent meetings"
            aria-label="View recent meetings"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-body)]"
          >
            <Clock className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-[32px] w-[124px] items-center justify-center gap-1.5 rounded-[8px] bg-[var(--bg-surface-subtle)] px-2.5 text-[13px] text-[var(--text-muted)] transition-colors hover:bg-[#e6e9ed] sm:w-[164px] sm:gap-2 sm:px-3 xl:w-[210px]"
          aria-label="Search meetings (Command+K)"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <span className="truncate">Search (⌘K)</span>
        </button>
      </div>

      {/* Right Utility Actions & User Avatar */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => router.push("/settings")}
          className="hidden whitespace-nowrap text-[13px] font-medium text-[var(--text-body)] hover:text-[var(--zoom-blue-primary)] xl:inline-block"
        >
          Admin Center
        </button>

        <button
          type="button"
          onClick={() =>
            showToast("Web client active — desktop download placeholder.", { type: "info" })
          }
          className="hidden h-[32px] items-center rounded-[8px] border border-[var(--border-default)] bg-white px-3.5 text-[13px] font-semibold text-[var(--zoom-blue-primary)] transition-colors hover:bg-[var(--bg-info-banner)] lg:inline-flex"
        >
          Download
        </button>

        <button
          type="button"
          onClick={() =>
            showToast("Assignment demo — all core features enabled without upgrade.", {
              type: "info",
            })
          }
          className="hidden h-[32px] items-center rounded-[8px] bg-[var(--zoom-blue-primary)] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--zoom-blue-hover)] lg:inline-flex"
        >
          Upgrade
        </button>

        <button
          type="button"
          onClick={() => router.push("/meetings?tab=upcoming")}
          title="Upcoming meeting reminders"
          aria-label="Notifications"
          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-body)] hover:bg-[var(--bg-surface-subtle)]"
        >
          <Bell className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleProfile}
          aria-expanded={profileOpen}
          aria-label="Open profile menu"
          className="relative flex h-[32px] w-[32px] items-center justify-center rounded-full bg-[#e05252] text-[12px] font-semibold text-white ring-2 ring-white transition-transform hover:scale-105"
        >
          {getInitials(user?.name)}
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#23a55a]"
            aria-hidden="true"
          />
        </button>
      </div>
    </header>
  );
}
