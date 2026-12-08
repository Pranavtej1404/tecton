export function HeroBoundaryArcs({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`pointer-events-none opacity-45 ${className}`.trim()}
      viewBox="0 0 300 300"
      fill="none"
      aria-hidden="true"
    >
      <path d="M290 10C140 10 10 140 10 290" stroke="#C9BEA8" strokeWidth="1.5" />
      <path
        d="M290 50C165 50 50 165 50 290"
        stroke="#C9BEA8"
        strokeWidth="1"
        strokeDasharray="6 6"
      />
    </svg>
  );
}

export function CtaBoundaryCurve({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`w-full h-6 text-on-deep-pitch opacity-40 ${className}`.trim()}
      viewBox="0 0 800 24"
      fill="none"
      aria-hidden="true"
    >
      <path d="M0 22 Q400 2 800 22" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function FooterBoundaryCurve() {
  return (
    <div className="w-full overflow-hidden leading-none">
      <svg
        className="w-full h-8 text-deep-pitch block"
        viewBox="0 0 1440 32"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 32 Q720 0 1440 32 L1440 32 L0 32 Z" fill="currentColor" />
        <path d="M0 31 Q720 1 1440 31" stroke="#C9BEA8" strokeWidth="1.5" fill="none" />
      </svg>
    </div>
  );
}
