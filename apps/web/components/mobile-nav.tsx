"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { primaryNav } from "@/lib/site";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-sm border border-burgundy/20 text-burgundy"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
      </button>
      {open ? (
        <nav id={panelId} aria-label="Primary" className="absolute inset-x-0 top-full z-40 border-b border-midnight/10 bg-sand px-5 py-4 shadow-lg">
          <ul className="flex flex-col">
            {primaryNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="block rounded-md py-3 text-base font-semibold text-midnight"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/login" className="block rounded-md py-3 text-base font-semibold text-midnight" onClick={() => setOpen(false)}>
                Client login
              </Link>
            </li>
            <li className="pt-2">
              <Link
                href="/book"
                className="inline-flex min-h-12 items-center rounded-sm bg-burgundy px-5 text-sm font-semibold text-white"
                onClick={() => setOpen(false)}
              >
                Book a consultation
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
