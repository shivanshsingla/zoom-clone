"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth = "max-w-[448px]",
  dark = false,
  showClose = true,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === "string" ? title : "Dialog"}
    >
      <div
        className={`w-full ${maxWidth} rounded-[16px] p-6 shadow-[var(--shadow-modal)] ${
          dark
            ? "border border-[#35373a] bg-[#1e1f21] text-white"
            : "bg-white text-[var(--text-primary)]"
        }`}
      >
        {(title || showClose) && (
          <div className="mb-4 flex items-center justify-between gap-3">
            {title ? (
              <h2
                className={`text-[19px] font-bold leading-snug ${
                  dark ? "text-white" : "text-[var(--text-heading-dark)]"
                }`}
              >
                {title}
              </h2>
            ) : (
              <span />
            )}
            {showClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className={`rounded-lg p-1.5 transition-colors ${
                  dark
                    ? "text-[#939ba4] hover:bg-white/10 hover:text-white"
                    : "text-[#68696b] hover:bg-[#eff1f3] hover:text-[#2a2b2d]"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <div>{children}</div>
        {footer && <div className="mt-6 flex items-center justify-end gap-2.5">{footer}</div>}
      </div>
    </div>
  );
}
