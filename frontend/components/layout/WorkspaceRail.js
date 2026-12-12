"use client";

import Link from "next/link";
import {
  Home,
  MessageSquare,
  Calendar,
  BookUser,
  MoreHorizontal,
  Settings,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";

export function WorkspaceRail({ active = "home" }) {
  const { showToast } = useToast();

  const items = [
    { id: "home", label: "Home", href: "/", icon: Home },
    { id: "chat", label: "Chat", href: "/chat", icon: MessageSquare },
    { id: "meetings", label: "Calendar", href: "/meetings", icon: Calendar },
    {
      id: "contacts",
      label: "Contacts",
      href: null,
      icon: BookUser,
      placeholderMsg: "Contacts directory placeholder — use Invite Link to share meetings with anyone.",
    },
    { id: "schedule", label: "More", href: "/meetings?tab=recent", icon: MoreHorizontal },
  ];

  return (
    <>
      {/* Desktop Left Icon Rail (#F2F4F6) matching Workplace reference */}
      <aside
        aria-label="Workspace navigation"
        className="hidden w-[68px] shrink-0 flex-col items-center justify-between bg-[var(--bg-rail)] py-3 md:sticky md:top-[56px] md:flex md:h-[calc(100vh-56px)]"
      >
        <div className="flex w-full flex-col items-center gap-1.5 px-1.5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const baseClass = `flex w-[54px] flex-col items-center justify-center gap-1 rounded-[10px] py-2 text-[11px] font-medium transition-all ${
              isActive
                ? "bg-white text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-[#e2e4e8]"
                : "text-[var(--text-muted)] hover:bg-white/70 hover:text-[var(--text-primary)]"
            }`;

            if (item.href) {
              return (
                <Link key={item.id} href={item.href} className={baseClass}>
                  <Icon className="h-[19px] w-[19px]" strokeWidth={1.85} />
                  <span>{item.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => showToast(item.placeholderMsg, { type: "info" })}
                className={baseClass}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={1.85} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-col items-center px-1.5">
          <Link
            href="/settings"
            className={`flex w-[54px] flex-col items-center justify-center gap-1 rounded-[10px] py-2 text-[11px] font-medium transition-all ${
              active === "settings"
                ? "bg-white text-[var(--text-primary)] shadow-[var(--shadow-card-subtle)] ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-muted)] hover:bg-white/60 hover:text-[var(--text-body)]"
            }`}
          >
            <Settings className="h-[19px] w-[19px]" strokeWidth={1.85} />
            <span>Settings</span>
          </Link>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-[56px] items-center justify-around border-t border-[var(--border-default)] bg-[var(--bg-rail)] px-2 md:hidden"
      >
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${
            active === "home" ? "text-[var(--zoom-blue-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>
        <Link
          href="/chat"
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${
            active === "chat" ? "text-[var(--zoom-blue-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          <span>Chat</span>
        </Link>
        <Link
          href="/meetings"
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${
            active === "meetings" ? "text-[var(--zoom-blue-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <Calendar className="h-5 w-5" />
          <span>Calendar</span>
        </Link>
        <Link
          href="/schedule"
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${
            active === "schedule" ? "text-[var(--zoom-blue-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span>Schedule</span>
        </Link>
        <Link
          href="/settings"
          className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${
            active === "settings" ? "text-[var(--zoom-blue-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <Settings className="h-5 w-5" />
          <span>Settings</span>
        </Link>
      </nav>
    </>
  );
}
