import { useEffect, useRef } from "react";

type Star = { x: number; y: number; r: number; a: number; tint: number };

// Small seeded generator so the sky looks the same on every visit.
function mulberry32(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const TINTS = ["255,255,255", "205,220,255", "255,238,214", "180,200,255"] as const;

const FAINT_LAYERS = [
  { count: 700, duration: 2.6, delay: -0.4 },
  { count: 700, duration: 3.7, delay: -2.1 },
  { count: 650, duration: 4.9, delay: -1.3 },
  { count: 650, duration: 6.3, delay: -3.8 },
];
const GLOW_LAYERS = [
  { count: 16, duration: 2.1, delay: -0.9 },
  { count: 14, duration: 3.3, delay: -2.4 },
  { count: 12, duration: 4.7, delay: -1.7 },
];

function makeStars(count: number, seed: number, bright: boolean): Star[] {
  const rand = mulberry32(seed);
  return Array.from({ length: count }, () => {
    const m = rand();
    return {
      x: rand(),
      y: rand(),
      r: bright ? 0.9 + rand() * 0.9 : 0.25 + m * m * 0.95,
      a: bright ? 0.8 + rand() * 0.2 : 0.25 + rand() * 0.7,
      tint: Math.floor(rand() * TINTS.length),
    };
  });
}

function drawLayer(canvas: HTMLCanvasElement, stars: Star[], bright: boolean) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const s of stars) {
    const x = s.x * w;
    const y = s.y * h;
    const tint = TINTS[s.tint] ?? TINTS[0];
    if (bright) {
      const glowR = s.r * 7;
      const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
      g.addColorStop(0, `rgba(${tint},${0.55 * s.a})`);
      g.addColorStop(0.25, `rgba(${tint},${0.16 * s.a})`);
      g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
      // Fine diffraction spikes, like a telescope eyepiece
      ctx.strokeStyle = `rgba(${tint},${0.28 * s.a})`;
      ctx.lineWidth = 0.5;
      const spike = s.r * 6;
      ctx.beginPath();
      ctx.moveTo(x - spike, y);
      ctx.lineTo(x + spike, y);
      ctx.moveTo(x, y - spike);
      ctx.lineTo(x, y + spike);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(${tint},${s.a})`;
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function Starfield() {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => {
    const layers = [
      ...FAINT_LAYERS.map((l, i) => ({
        stars: makeStars(l.count, 101 + i * 37, false),
        bright: false,
      })),
      ...GLOW_LAYERS.map((l, i) => ({
        stars: makeStars(l.count, 907 + i * 53, true),
        bright: true,
      })),
    ];
    const draw = () => {
      layers.forEach((layer, i) => {
        const canvas = refs.current[i];
        if (canvas) drawLayer(canvas, layer.stars, layer.bright);
      });
    };
    draw();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(draw, 120);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {[...FAINT_LAYERS, ...GLOW_LAYERS].map((layer, i) => (
        <canvas
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="star-layer absolute inset-0 h-full w-full"
          style={{
            animation: `twinkle ${layer.duration}s ease-in-out ${layer.delay}s infinite alternate`,
          }}
        />
      ))}
    </div>
  );
}
