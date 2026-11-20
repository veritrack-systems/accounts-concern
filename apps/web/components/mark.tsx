import Image from "next/image";

export function Mark({ className, title, tone = "default" }: {
  className?: string; title?: string; tone?: "default" | "white" | "burgundy";
}) {
  const src = tone === "default" ? "/brand/mark.svg" : `/brand/mark-${tone}.svg`;
  return <Image src={src} width={1158} height={868} className={className} alt={title ?? ""} unoptimized />;
}
