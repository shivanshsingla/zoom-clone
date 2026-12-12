"use client";

import { AppShell } from "@/components/layout/AppShell";
import { WorkplaceChat } from "@/components/chat/WorkplaceChat";

export default function ChatPage() {
  return (
    <AppShell activeRail="chat">
      <WorkplaceChat />
    </AppShell>
  );
}
