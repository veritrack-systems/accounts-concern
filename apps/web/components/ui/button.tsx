import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonStyles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-gold text-midnight hover:bg-[#c9921d] focus-visible:outline-midnight",
        secondary: "bg-midnight text-sand hover:bg-[#1d2d52] focus-visible:outline-gold",
        outline:
          "border border-midnight/30 bg-transparent text-midnight hover:border-midnight hover:bg-white focus-visible:outline-midnight",
        outlineLight:
          "border border-sand/70 bg-transparent text-sand hover:bg-white/10 focus-visible:outline-gold",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = VariantProps<typeof buttonStyles> & {
  className?: string;
  children: React.ReactNode;
  href?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
};

export function Button({ variant, className, href, children, type = "button", disabled, onClick }: ButtonProps) {
  const classes = cn(buttonStyles({ variant }), className);
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
