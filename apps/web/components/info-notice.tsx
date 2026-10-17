export function InfoNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-l-4 border-gold bg-white px-4 py-3 text-sm leading-relaxed text-muted">{children}</p>
  );
}
