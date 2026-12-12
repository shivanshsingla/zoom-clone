"use client";

import { useRouter } from "next/navigation";
import { Disc, FileText, NotebookPen } from "lucide-react";
import { useToast } from "@/hooks/useToast";

export function WorkspaceFeatureChips() {
  const router = useRouter();
  const { showToast } = useToast();

  const chips = [
    {
      label: "Recordings",
      icon: Disc,
      iconBg: "bg-[#fdecec]",
      iconColor: "text-[#e5484d]",
      onClick: () => router.push("/meetings?tab=recent"),
    },
    {
      label: "Summaries",
      icon: FileText,
      iconBg: "bg-[#eef2fe]",
      iconColor: "text-[#5b6ef5]",
      onClick: () =>
        showToast("Meeting Summaries placeholder — view past meetings in Recent Meetings.", {
          type: "info",
        }),
    },
    {
      label: "My Notes",
      icon: NotebookPen,
      iconBg: "bg-[#f3eefc]",
      iconColor: "text-[#8b5cf6]",
      onClick: () =>
        showToast("My Notes placeholder — schedule or start a meeting from the dashboard.", {
          type: "info",
        }),
    },
  ];

  return (
    <div
      data-testid="workspace-feature-chips"
      className="mt-6 grid w-full max-w-[580px] grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {chips.map((chip) => {
        const Icon = chip.icon;
        return (
          <button
            key={chip.label}
            type="button"
            onClick={chip.onClick}
            className="flex h-[50px] w-full items-center gap-3 rounded-[12px] border border-[var(--border-default)] bg-white px-4 text-[13.5px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-card-subtle)] transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] ${chip.iconBg} ${chip.iconColor}`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.85} />
            </span>
            <span className="truncate">{chip.label}</span>
          </button>
        );
      })}
    </div>
  );
}
