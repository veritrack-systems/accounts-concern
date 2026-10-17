import Link from "next/link";
import { firm } from "@/config/firm";
import { Mark } from "@/components/mark";

export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const nameClass = tone === "light" ? "text-sand" : "text-midnight";
  const taglineClass = tone === "light" ? "text-gold" : "text-clay";
  return (
    <Link href="/" className="flex min-w-0 items-center gap-3 rounded-md">
      <Mark className="size-10 shrink-0" />
      <span className="min-w-0">
        <span className={`block truncate font-sans text-[15px] font-bold leading-tight ${nameClass}`}>
          {firm.name}
        </span>
        {firm.tagline ? (
          <span className={`mt-1 hidden font-serif text-[11px] leading-none tracking-[0.12em] uppercase md:block ${taglineClass}`}>
            {firm.tagline}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
