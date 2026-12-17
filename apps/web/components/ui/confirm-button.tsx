"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A destructive action that arms on first press and fires on the second.
 *
 * Every irreversible action in the portal (remove a company, revoke access,
 * cancel an appointment) previously fired on a single click or used
 * `window.prompt`. Arming in place avoids a modal for small actions while still
 * making the second press deliberate; it disarms on blur.
 */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = "Confirm",
  tone = "danger",
  disabled,
  className,
}: {
  onConfirm: () => void;
  children: React.ReactNode;
  confirmLabel?: string;
  tone?: "danger" | "neutral";
  disabled?: boolean;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (armed) {
          onConfirm();
          setArmed(false);
        } else {
          setArmed(true);
        }
      }}
      onBlur={() => setArmed(false)}
      aria-live="polite"
      className={cn(
        "rounded border px-2 py-1 text-xs font-medium transition-colors disabled:opacity-60",
        armed
          ? "border-clay bg-[#fdf1ee] text-[#9b2c1b]"
          : tone === "danger"
            ? "border-clay/30 text-clay hover:bg-[#fdf1ee]"
            : "border-line text-muted hover:border-burgundy hover:text-burgundy",
        className,
      )}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
