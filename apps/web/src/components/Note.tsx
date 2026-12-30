import { useMemo, type ReactNode } from 'react';
import { guilloche, NOTE } from '../lib/guilloche';

/** Rupee note colours, each with the text colour that was checked against it (docs/DESIGN.md). */
export const noteColours = {
  10: ['#7a4b32', '#ffffff'],
  20: ['#c9cf4a', '#14312d'],
  50: ['#0e7490', '#ffffff'],
  100: ['#b7a6dc', '#14312d'],
  200: ['#f4b41a', '#14312d'],
  500: ['#5f6b66', '#ffffff'],
  2000: ['#a81e62', '#ffffff'],
} as const;
export type NoteColour = keyof typeof noteColours;

export function Pattern({ seed, className = '' }: { seed: string; className?: string }) {
  const lines = useMemo(() => guilloche(seed), [seed]);
  return (
    <svg
      viewBox={`0 0 ${NOTE.width} ${NOTE.height}`}
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 size-full ${className}`}
    >
      <g fill="none" stroke="currentColor" strokeWidth="0.7">
        {lines.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

export function Note({ seed, colour, className = '', children }: { seed: string; colour: NoteColour; className?: string; children?: ReactNode }) {
  const [background, color] = noteColours[colour];
  return (
    <div className={`relative overflow-hidden rounded-note ${className}`} style={{ background, color }}>
      <Pattern seed={seed} className="opacity-35" />
      <div className="relative">{children}</div>
    </div>
  );
}
