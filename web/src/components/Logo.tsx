export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M14 50 32 13l18 37" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M22 38h20" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="13" r="5.5" fill="var(--color-accent)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark />
      <span className="text-[1.05rem] font-semibold tracking-[0.18em]">AETHERIS</span>
    </span>
  );
}
