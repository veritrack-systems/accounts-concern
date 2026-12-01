"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const STORAGE_KEY = "ac-cookie-notice";

export function CookieBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== "acknowledged") setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  if (!open) return null;

  function acknowledge() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "acknowledged");
    } catch {
      // Private mode can block storage. Hiding the banner for this view is enough.
    }
    setOpen(false);
  }

  return (
    <aside aria-label="Cookie notice" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-5 py-4 shadow-lg">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <p className="max-w-3xl text-sm leading-relaxed text-midnight">
          This site does not use analytics or advertising cookies. We store your acknowledgement of this notice in
          this browser.{" "}
          <Link href="/cookies" className="font-semibold text-clay underline underline-offset-2">
            Cookie notice
          </Link>
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white"
          onClick={acknowledge}
        >
          Acknowledge
        </button>
      </div>
    </aside>
  );
}
