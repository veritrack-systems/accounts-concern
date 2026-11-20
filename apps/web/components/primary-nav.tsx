"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { primaryNav } from "@/lib/site";

export function PrimaryNav() {
  const pathname = usePathname();
  return <nav className="desktop-nav" aria-label="Primary">
    {primaryNav.map(item => <Link key={item.href} href={item.href} aria-current={pathname.startsWith(item.href) ? "page" : undefined}>{item.label}</Link>)}
  </nav>;
}
