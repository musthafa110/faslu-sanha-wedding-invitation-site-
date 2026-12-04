export function ArchBackdropPattern() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center"
    >
      <svg
        viewBox="0 0 800 960"
        fill="none"
        className="w-[min(94vw,760px)] h-auto text-[#A98743] opacity-[0.11]"
      >
        <path
          d="M80 940 V390 C80 215, 220 115, 400 45 C580 115, 720 215, 720 390 V940"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M112 940 V398 C112 238, 240 144, 400 82 C560 144, 688 238, 688 398 V940"
          stroke="currentColor"
          strokeWidth="0.75"
          strokeDasharray="4 6"
        />
        <g transform="translate(400 45)">
          <rect
            x="-9"
            y="-9"
            width="18"
            height="18"
            stroke="currentColor"
            strokeWidth="0.75"
          />
          <rect
            x="-9"
            y="-9"
            width="18"
            height="18"
            transform="rotate(45)"
            stroke="currentColor"
            strokeWidth="0.75"
          />
          <circle r="2.2" fill="currentColor" />
        </g>
      </svg>
    </div>
  );
}

export function SubtleRosetteAccent({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="w-4 h-4 text-[#A98743]/75"
      >
        <rect x="9" y="9" width="14" height="14" stroke="currentColor" strokeWidth="1" />
        <rect
          x="9"
          y="9"
          width="14"
          height="14"
          transform="rotate(45 16 16)"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="16" cy="16" r="1.75" fill="currentColor" />
      </svg>
    </div>
  );
}
