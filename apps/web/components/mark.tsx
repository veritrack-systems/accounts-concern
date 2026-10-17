import { colors } from "@accounts/brand";

type MarkProps = {
  className?: string;
  title?: string;
};

export function Mark({ className, title }: MarkProps) {
  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width="96" height="96" rx="48" fill={colors.midnight} />
      <g transform="translate(22 22)">
        <rect width="24" height="24" fill={colors.gold} />
        <rect x="28" width="24" height="24" fill={colors.terracotta} />
        <rect y="28" width="24" height="24" fill={colors.kenteGreen} />
        <rect x="28" y="28" width="24" height="24" fill={colors.sand} />
      </g>
    </svg>
  );
}
