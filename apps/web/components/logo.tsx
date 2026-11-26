import Link from "next/link";
import { firm } from "@/config/firm";
import { Mark } from "@/components/mark";

export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" className="flex min-w-0 shrink-0 items-center gap-3 rounded-sm">
      <Mark className="h-11 w-[59px] shrink-0" tone={tone === "light" ? "white" : "default"} />
      <span className="min-w-0">
        <span className={`logo-name block font-serif ${tone === "light" ? "text-ivory" : "text-burgundy"}`}>{firm.name}</span>
        <span className={`logo-tagline block uppercase ${tone === "light" ? "text-[#e3d5d0]" : "text-muted"}`}>{firm.tagline}</span>
      </span>
    </Link>
  );
}
