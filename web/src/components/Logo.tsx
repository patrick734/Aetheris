export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M12 52 32 11l20 41" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinejoin="miter" strokeLinecap="square" />
      <path d="M21 39h22" stroke="currentColor" strokeWidth="5.5" />
      <circle cx="32" cy="11" r="5" fill="currentColor" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-3">
      <Mark />
      <span className="text-[0.82rem] font-normal tracking-[0.34em]">AETHERIS</span>
    </span>
  );
}
