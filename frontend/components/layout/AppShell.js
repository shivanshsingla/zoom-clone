"use client";

import { useEffect, useState } from "react";
import { TopBar } from "./TopBar";
import { WorkspaceRail } from "./WorkspaceRail";
import { SearchCommandModal } from "./SearchCommandModal";
import { ProfileMenuPopover } from "./ProfileMenuPopover";
import { fetchCurrentUser, getStoredUser } from "@/lib/api";

export function AppShell({ activeRail = "home", children }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [user, setUser] = useState(() => getStoredUser());

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((u) => {
        if (active && u) setUser(u);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <TopBar
        user={user}
        onOpenSearch={() => setSearchOpen(true)}
        onToggleProfile={() => setProfileOpen((v) => !v)}
        profileOpen={profileOpen}
      />

      <div className="flex flex-1">
        <WorkspaceRail active={activeRail} />
        <main className="flex flex-1 flex-col overflow-x-hidden pb-16 md:pb-4">
          <div className="flex-1">{children}</div>
          <footer className="mt-auto px-6 py-2.5 text-center text-[11px] text-[var(--text-subtle)]">
            Independent full-stack assignment prototype — not an official Zoom Communications service.
          </footer>
        </main>
      </div>

      <SearchCommandModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
      <ProfileMenuPopover
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
      />
    </div>
  );
}
