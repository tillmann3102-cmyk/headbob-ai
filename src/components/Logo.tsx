import { useId } from 'react';

/** HEADBOB AI mark: a head mid-nod with motion arcs inside a violet→electric-blue tile. */
export function LogoMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b35ff" />
          <stop offset="0.55" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#1f7bff" />
        </linearGradient>
        <radialGradient id={`h${id}`} cx="0.3" cy="0.2" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#g${id})`} />
      <rect width="64" height="64" rx="18" fill={`url(#h${id})`} />
      {/* motion arcs */}
      <path d="M44 17c4 3 6 7.5 6 12.5" stroke="#9fe8ff" strokeWidth="3.2" strokeLinecap="round" fill="none" opacity="0.95" />
      <path d="M49.5 12.5c5.5 4.5 8.5 10.5 8.5 17" stroke="#9fe8ff" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.55" />
      {/* head tilted mid-bob */}
      <g transform="rotate(-12 30 34)">
        <ellipse cx="30" cy="28" rx="11" ry="12.5" fill="#fff" />
        <path d="M14 54c1.5-9 8-14 16-14s14.5 5 16 14" fill="#fff" opacity="0.92" />
      </g>
      {/* beat dots */}
      <circle cx="13" cy="14" r="2.4" fill="#fff" opacity="0.8" />
      <circle cx="20" cy="10" r="1.6" fill="#fff" opacity="0.5" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none" aria-label="HEADBOB AI">
      <LogoMark size={compact ? 30 : 36} />
      <span className="font-display text-[19px] leading-none font-bold tracking-[-0.04em] text-ink">
        HEADBOB
        <span className="ml-1 inline-flex -translate-y-[1px] items-center rounded-md bg-brand px-1.5 py-[3px] text-[11px] font-bold tracking-normal text-white shadow-[0_4px_14px_-4px_rgb(123_47_247/0.7)]">
          AI
        </span>
      </span>
    </span>
  );
}
