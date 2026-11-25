"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { primaryNav } from "@/lib/site";

const resourceLinks = primaryNav.filter(item => ["/industries", "/insights", "/tax-calendar"].includes(item.href));
const directLinks = primaryNav.filter(item => item.href !== "/contact" && !resourceLinks.some(resource => resource.href === item.href));

export function PrimaryNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const resourcesRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!resourcesRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  return <nav className="desktop-nav" aria-label="Primary">
    <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
    {directLinks.map(item => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} aria-current={pathname.startsWith(item.href) ? "page" : undefined}>{item.href === "/properties" ? "Properties" : item.label}</Link>)}
    <div className="nav-resources" ref={resourcesRef} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls="desktop-resources" className={resourceLinks.some(item => pathname.startsWith(item.href)) ? "nav-resource-active" : undefined} onClick={() => setOpen(value => !value)}>Resources <ChevronDown aria-hidden="true" /></button>
      {open && <div id="desktop-resources" className="nav-resource-panel">{resourceLinks.map(item => <Link key={item.href} href={item.href} aria-current={pathname.startsWith(item.href) ? "page" : undefined} onClick={() => setOpen(false)}>{item.label}</Link>)}</div>}
    </div>
    <Link href="/contact" onClick={() => setOpen(false)} aria-current={pathname.startsWith("/contact") ? "page" : undefined}>Contact</Link>
  </nav>;
}
