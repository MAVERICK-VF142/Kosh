import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { guilloche, NOTE } from '../lib/guilloche';
import { useTheme } from '../lib/theme';

/** Rupee note colours by daylight (fill, text) and under a UV lamp (glow). Checked in docs/DESIGN.md. */
export const noteColours = {
  10: ['#7a4b32', '#ffffff', '#ff9e6b'],
  20: ['#c9cf4a', '#10123f', '#e5f25a'],
  50: ['#0e7490', '#ffffff', '#3fe0f0'],
  100: ['#b7a6dc', '#10123f', '#b79cff'],
  200: ['#f4b41a', '#10123f', '#ffc02e'],
  500: ['#5f6b66', '#ffffff', '#8cf0b4'],
  2000: ['#a81e62', '#ffffff', '#ff6fb5'],
} as const;
export type NoteColour = keyof typeof noteColours;

const noteStyle = (colour: NoteColour) => {
  const [fill, text, glow] = noteColours[colour];
  return { '--fill': fill, '--text': text, '--glow': glow } as CSSProperties;
};

/**
 * The engraving. It unwinds once when it appears, then follows a finger or mouse on the note, and
 * draws nothing while still, so it costs no battery.
 */
export function Pattern({ seed, className = '' }: { seed: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  useEffect(() => {
    const canvas = ref.current!;
    const note = canvas.parentElement!;
    const pen = canvas.getContext('2d');
    if (!pen) return;
    const lines = guilloche(seed);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let turn = still ? 0 : -2.4;
    let target = 0;
    let frame = 0;
    let last = 0;

    const draw = () => {
      const { width, height } = canvas;
      const scale = Math.max(width / NOTE.width, height / NOTE.height);
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.setTransform(scale, 0, 0, scale, width - NOTE.width * scale, (height - NOTE.height * scale) / 2);
      pen.strokeStyle = getComputedStyle(canvas).color;
      pen.globalCompositeOperation = theme === 'dark' ? 'lighter' : 'source-over';
      for (const { points, closed } of lines(turn)) {
        pen.beginPath();
        points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
        if (closed) pen.closePath();
        if (theme === 'dark') {
          pen.globalAlpha = 0.13; // the glow: the same line, wide and faint
          pen.lineWidth = 4;
          pen.stroke();
          pen.globalAlpha = 1;
        }
        pen.lineWidth = 0.7;
        pen.stroke();
      }
      note.style.setProperty('--tilt', turn.toFixed(3));
    };
    const step = (now: number) => {
      const gap = target - turn;
      turn += gap * (1 - Math.exp(-Math.min(now - last, 50) / 320));
      last = now;
      if (Math.abs(gap) < 0.004) turn = target;
      draw();
      frame = turn === target ? 0 : requestAnimationFrame(step);
    };
    const move = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const follow = (e: PointerEvent) => {
      const box = note.getBoundingClientRect();
      target = ((e.clientX - box.left) / box.width - 0.5) * 2;
      move();
    };
    const rest = () => {
      target = 0;
      move();
    };
    const size = new ResizeObserver(([entry]) => {
      const sharp = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(entry!.contentRect.width * sharp);
      canvas.height = Math.round(entry!.contentRect.height * sharp);
      draw();
    });
    size.observe(canvas);
    if (!still) {
      move();
      note.addEventListener('pointermove', follow);
      for (const end of ['pointerleave', 'pointercancel'] as const) note.addEventListener(end, rest);
    }
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      note.removeEventListener('pointermove', follow);
      for (const end of ['pointerleave', 'pointercancel'] as const) note.removeEventListener(end, rest);
    };
  }, [seed, theme]);
  return <canvas ref={ref} aria-hidden="true" className={`note-lines pointer-events-none absolute inset-0 size-full ${className}`} />;
}

/** The security thread. Like the real one it goes from green to blue as the note is tilted. */
/** With words on the note, it starts below them. */
const Thread = ({ low }: { low: boolean }) => <span aria-hidden="true" className={`note-thread ${low ? 'mask-t-from-[calc(100%-6.5rem)] mask-t-to-[calc(100%-5rem)]' : ''} absolute inset-y-0 left-[46%] w-1`} />;

export function Note({ seed, colour, className = '', children }: { seed: string; colour: NoteColour; className?: string; children?: ReactNode }) {
  return (
    <div className={`note relative overflow-hidden rounded-note ${className}`} style={noteStyle(colour)}>
      <Pattern seed={seed} />
      <Thread low={Boolean(children)} />
      <div className="relative">{children}</div>
    </div>
  );
}

/** An empty screen: a note's engraving with the words under it, never on top of it. */
export const Blank = ({ seed, colour, title, text }: { seed: string; colour: NoteColour; title: string; text: string }) => (
  <section>
    <Note seed={seed} colour={colour} className="aspect-[9/5] w-full" />
    <h2 className="mt-6 text-2xl">{title}</h2>
    <p className="mt-1.5 max-w-sm text-muted">{text}</p>
  </section>
);
