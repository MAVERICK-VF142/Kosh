/**
 * The engraved line pattern on a note, worked out from an id: the same id always gives the same
 * pattern. Drawn in a 360 × 200 box.
 */
export interface Line {
  points: [number, number][];
  closed: boolean;
}
export const NOTE = { width: 360, height: 200 };

/** Small repeatable random numbers (FNV-1a, then mulberry32). */
function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `turn` slides the lines through each other, as when a real note is tilted. 0 is the note at rest. */
export function guilloche(seed: string): (turn?: number) => Line[] {
  const next = random(seed);
  const pick = (from: number, to: number) => from + next() * (to - from);
  const petals = Math.round(pick(7, 16));
  const inner = Math.round(pick(2, 5));
  const cy = pick(92, 116);
  const size = pick(62, 78);
  const cx = pick(256, 346 - size); // the whole rosette stays on the note
  const depth = pick(0.18, 0.34);
  const waves = pick(1.5, 3.5);
  const base = pick(120, 150);

  return (turn = 0) => {
    const lines: Line[] = [];
    // A band of crossing waves, the full width of the note.
    for (let i = 0; i < 10; i++) {
      const phase = (i / 10) * Math.PI * 2 + turn;
      const points: [number, number][] = [];
      for (let x = 0; x <= NOTE.width; x += 6) {
        const t = (x / NOTE.width) * Math.PI * 2;
        points.push([x, base + 30 * Math.sin(waves * t + phase) * Math.cos(t * 0.5 + phase / 2)]);
      }
      lines.push({ points, closed: false });
    }
    // A rosette at the right: one petalled ring, turned a little for each line.
    for (let i = 0; i < 9; i++) {
      const phase = (i / 9) * Math.PI * 2 + turn * 2;
      const points: [number, number][] = [];
      for (let k = 0; k < 240; k++) {
        const a = (k / 240) * Math.PI * 2;
        const r = size * (1 - depth + depth * Math.sin(petals * a + phase) * Math.cos(inner * a - turn));
        points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      lines.push({ points, closed: true });
    }
    return lines;
  };
}
