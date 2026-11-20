import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonStyles = cva(
  "inline-flex min-h-12 items-center justify-center gap-3 rounded-sm px-6 py-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 disabled:pointer-events-none disabled:opacity-60",
  { variants: { variant: {
    primary: "bg-burgundy text-white hover:bg-burgundy-deep focus-visible:outline-burgundy",
    secondary: "bg-ivory text-burgundy hover:bg-parchment focus-visible:outline-brass",
    outline: "border border-burgundy/30 bg-transparent text-burgundy hover:border-burgundy hover:bg-white focus-visible:outline-burgundy",
    outlineLight: "border border-ivory/60 bg-transparent text-ivory hover:bg-white/10 focus-visible:outline-brass",
  } }, defaultVariants: { variant: "primary" } },
);
type ButtonProps = VariantProps<typeof buttonStyles> & {
  className?: string; children: React.ReactNode; href?: string;
  type?: "button" | "submit"; disabled?: boolean; onClick?: () => void;
};
export function Button({ variant, className, href, children, type = "button", disabled, onClick }: ButtonProps) {
  const classes = cn(buttonStyles({ variant }), className);
  return href ? <Link href={href} className={classes}>{children}</Link> :
    <button type={type} className={classes} disabled={disabled} onClick={onClick}>{children}</button>;
}
