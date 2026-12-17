import { useEffect, useRef, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import fullSmall from "@/assets/moon-full-2048.webp.asset.json";
import fullLarge from "@/assets/moon-full-4096.webp.asset.json";
import reliefSmall from "@/assets/moon-relief-2048.webp.asset.json";
import reliefLarge from "@/assets/moon-relief-4096.webp.asset.json";
import { Starfield } from "@/components/Starfield";

type Phase = "full" | "crescent";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 16;
const CRESCENT_ANGLE = 2.58; // sun–moon–viewer angle in radians; a thin sliver is lit
const LIGHT_TILT = 0.3; // sunlight arrives from the upper right
const PHASE_MS = 1700;
const MASK_SIZE = 320;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

type Engine = {
  setPhase: (phase: Phase) => void;
  reset: () => void;
};

export function MoonExplorer() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [phase, setPhase] = useState<Phase>("full");
  const [zoom, setZoom] = useState(1);
  const [moved, setMoved] = useState(false);
  const [ready, setReady] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!stage || !canvas || !ctx) return;

    const mask = document.createElement("canvas");
    mask.width = MASK_SIZE;
    mask.height = MASK_SIZE;
    const maskCtx = mask.getContext("2d");
    const maskData = maskCtx?.createImageData(MASK_SIZE, MASK_SIZE);

    const s = {
      w: 0,
      h: 0,
      dpr: 1,
      baseR: 100,
      scale: 1,
      tx: 0,
      ty: 0,
      tScale: 1,
      tTx: 0,
      tTy: 0,
      angle: 0,
      fromAngle: 0,
      toAngle: 0,
      phaseStart: 0,
      dirty: true,
      last: 0,
      shownZoom: 1,
      shownMoved: false,
      full: null as HTMLImageElement | null,
      relief: null as HTMLImageElement | null,
    };

    const updateMask = () => {
      if (!maskCtx || !maskData) return;
      const a = s.angle;
      const lx = Math.sin(a) * Math.cos(LIGHT_TILT);
      const ly = -Math.sin(a) * Math.sin(LIGHT_TILT);
      const lz = Math.cos(a);
      const shadowAmount = smoothstep(0, 0.6, a);
      const earthshine = 0.085 * smoothstep(0.7, 2, a);
      const d = maskData.data;
      let p = 0;
      for (let j = 0; j < MASK_SIZE; j++) {
        const y = ((j + 0.5) / MASK_SIZE) * 2 - 1;
        for (let i = 0; i < MASK_SIZE; i++) {
          let x = ((i + 0.5) / MASK_SIZE) * 2 - 1;
          let yy = y;
          const r2 = x * x + yy * yy;
          let z = 0;
          if (r2 > 1) {
            const inv = 1 / Math.sqrt(r2);
            x *= inv;
            yy *= inv;
          } else {
            z = Math.sqrt(1 - r2);
          }
          const dot = x * lx + yy * ly + z * lz;
          const lit = 1 - shadowAmount * (1 - smoothstep(-0.03, 0.2, dot));
          const light = lit + earthshine * (1 - lit);
          d[p] = 3;
          d[p + 1] = 6;
          d[p + 2] = 15;
          d[p + 3] = Math.round((1 - light) * 255);
          p += 4;
        }
      }
      maskCtx.putImageData(maskData, 0, 0);
    };

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      s.w = rect.width;
      s.h = rect.height;
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(s.w * s.dpr);
      canvas.height = Math.round(s.h * s.dpr);
      s.baseR = Math.min(s.w * 0.4, s.h * 0.3, 380);
      s.dirty = true;
    };

    const clampPan = () => {
      const limit = s.baseR * s.tScale * 0.95 + Math.min(s.w, s.h) * 0.15;
      s.tTx = clamp(s.tTx, -limit, limit);
      s.tTy = clamp(s.tTy, -limit, limit);
    };

    // px, py are measured from the centre of the stage
    const zoomAt = (px: number, py: number, nextScale: number, immediate = false) => {
      const next = clamp(nextScale, MIN_ZOOM, MAX_ZOOM);
      const k = next / s.tScale;
      s.tTx = px - (px - s.tTx) * k;
      s.tTy = py - (py - s.tTy) * k;
      s.tScale = next;
      clampPan();
      if (immediate) {
        s.scale = s.tScale;
        s.tx = s.tTx;
        s.ty = s.tTy;
      }
      s.dirty = true;
    };

    const panBy = (dx: number, dy: number) => {
      s.tTx += dx;
      s.tTy += dy;
      clampPan();
      s.tx = s.tTx;
      s.ty = s.tTy;
      s.scale = s.tScale;
      s.dirty = true;
    };

    const draw = () => {
      const { w, h, dpr } = s;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2 + s.tx;
      const cy = h / 2 + s.ty;
      const R = s.baseR * s.scale;
      const lit = (1 + Math.cos(s.angle)) / 2;

      // Moonlight halo, leaning toward the sunlit side
      const off = R * 0.3 * (1 - lit);
      const gx = cx + Math.cos(LIGHT_TILT) * off;
      const gy = cy - Math.sin(LIGHT_TILT) * off;
      const halo = ctx.createRadialGradient(gx, gy, R * 0.85, gx, gy, R * 1.9);
      const strength = 0.05 + 0.2 * lit;
      halo.addColorStop(0, `rgba(205,218,255,${strength})`);
      halo.addColorStop(0.35, `rgba(150,175,255,${strength * 0.35})`);
      halo.addColorStop(1, "rgba(120,150,255,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#07080d";
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const T = R * 1.003; // hide the soft edge of the photo
      if (s.full) ctx.drawImage(s.full, cx - T, cy - T, T * 2, T * 2);
      const reliefMix = smoothstep(0.4, 1.9, s.angle);
      if (s.relief && reliefMix > 0.005) {
        ctx.globalAlpha = reliefMix;
        ctx.drawImage(s.relief, cx - T, cy - T, T * 2, T * 2);
        ctx.globalAlpha = 1;
      }
      // Gentle darkening toward the limb gives the disc its roundness
      const limb = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R);
      limb.addColorStop(0, "rgba(0,0,0,0)");
      limb.addColorStop(0.8, "rgba(0,0,0,0.1)");
      limb.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = limb;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      if (s.angle > 0.001) ctx.drawImage(mask, cx - T, cy - T, T * 2, T * 2);
      ctx.restore();
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - (s.last || now));
      s.last = now;

      if (s.angle !== s.toAngle) {
        const t = clamp((now - s.phaseStart) / PHASE_MS, 0, 1);
        s.angle = t >= 1 ? s.toAngle : s.fromAngle + (s.toAngle - s.fromAngle) * easeInOut(t);
        updateMask();
        s.dirty = true;
      }

      const ds = s.tScale - s.scale;
      const dx = s.tTx - s.tx;
      const dy = s.tTy - s.ty;
      if (Math.abs(ds) > s.scale * 0.0005 || Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
        const f = 1 - Math.exp(-dt / 80);
        s.scale += ds * f;
        s.tx += dx * f;
        s.ty += dy * f;
        s.dirty = true;
      } else if (ds !== 0 || dx !== 0 || dy !== 0) {
        s.scale = s.tScale;
        s.tx = s.tTx;
        s.ty = s.tTy;
        s.dirty = true;
      }

      if (!s.dirty) return;
      s.dirty = false;
      draw();

      const shown = Math.round(s.scale * 10) / 10;
      if (shown !== s.shownZoom) {
        s.shownZoom = shown;
        setZoom(shown);
      }
      const isMoved =
        Math.abs(s.tScale - 1) > 0.01 || Math.abs(s.tTx) > 1 || Math.abs(s.tTy) > 1;
      if (isMoved !== s.shownMoved) {
        s.shownMoved = isMoved;
        setMoved(isMoved);
      }
    };

    // --- Input ---------------------------------------------------------
    const local = (clientX: number, clientY: number) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: clientX - rect.left - rect.width / 2,
        y: clientY - rect.top - rect.height / 2,
      };
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const intensity = e.ctrlKey ? 0.01 : 0.0016;
      const p = local(e.clientX, e.clientY);
      zoomAt(p.x, p.y, s.tScale * Math.exp(-dy * intensity));
      setTouched(true);
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let pinchMid = { x: 0, y: 0 };

    const pinchState = () => {
      const pts = [...pointers.values()];
      const a = pts[0];
      const b = pts[1];
      if (!a || !b) return null;
      return {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e.clientX, e.clientY));
      const pinch = pinchState();
      if (pinch) {
        pinchDist = pinch.dist;
        pinchMid = pinch.mid;
      }
      setTouched(true);
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = local(e.clientX, e.clientY);
      pointers.set(e.pointerId, cur);
      if (pointers.size === 1) {
        panBy(cur.x - prev.x, cur.y - prev.y);
        return;
      }
      const pinch = pinchState();
      if (!pinch || pinchDist <= 0) return;
      zoomAt(pinch.mid.x, pinch.mid.y, s.tScale * (pinch.dist / pinchDist), true);
      panBy(pinch.mid.x - pinchMid.x, pinch.mid.y - pinchMid.y);
      pinchDist = pinch.dist;
      pinchMid = pinch.mid;
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      const pinch = pinchState();
      if (pinch) {
        pinchDist = pinch.dist;
        pinchMid = pinch.mid;
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      const p = local(e.clientX, e.clientY);
      zoomAt(p.x, p.y, s.tScale * 2);
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("dblclick", onDoubleClick);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    resize();
    updateMask();
    raf = requestAnimationFrame(frame);

    engineRef.current = {
      setPhase: (next) => {
        s.fromAngle = s.angle;
        s.toAngle = next === "crescent" ? CRESCENT_ANGLE : 0;
        s.phaseStart = performance.now();
      },
      reset: () => {
        s.tScale = 1;
        s.tTx = 0;
        s.tTy = 0;
        s.dirty = true;
      },
    };

    // Quick first view, then sharper images for close-up observing
    let cancelled = false;
    const lowMemory =
      "deviceMemory" in navigator &&
      typeof navigator.deviceMemory === "number" &&
      navigator.deviceMemory < 4;
    (async () => {
      try {
        const [full, relief] = await Promise.all([
          loadImage(fullSmall.url),
          loadImage(reliefSmall.url),
        ]);
        if (cancelled) return;
        s.full = full;
        s.relief = relief;
        s.dirty = true;
        setReady(true);
        if (lowMemory) return;
        const [fullHd, reliefHd] = await Promise.all([
          loadImage(fullLarge.url),
          loadImage(reliefLarge.url),
        ]);
        if (cancelled) return;
        s.full = fullHd;
        s.relief = reliefHd;
        s.dirty = true;
      } catch (error) {
        console.error(error);
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      stage.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("dblclick", onDoubleClick);
      engineRef.current = null;
    };
  }, []);

  const choosePhase = (next: Phase) => {
    setPhase(next);
    engineRef.current?.setPhase(next);
  };

  return (
    <main
      ref={stageRef}
      className="fixed inset-0 overflow-hidden select-none"
      style={{ background: "var(--gradient-sky)" }}
    >
      <Starfield />

      <canvas
        ref={canvasRef}
        role="img"
        aria-label={phase === "full" ? "The full Moon" : "A thin crescent Moon"}
        className={`absolute inset-0 h-full w-full cursor-grab touch-none transition-opacity duration-1000 active:cursor-grabbing ${ready ? "opacity-100" : "opacity-0"}`}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "var(--gradient-eyepiece)" }}
      />

      <header className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] text-center">
        <p className="text-[0.62rem] font-light tracking-[0.5em] text-muted-foreground uppercase sm:text-xs">
          Lunar Observatory
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-medium tracking-[0.32em] text-primary sm:text-4xl">
          MY MOON WORLD
        </h1>
      </header>

      {!ready && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs tracking-[0.4em] text-muted-foreground uppercase">
          Focusing telescope…
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p
          className={`text-center text-[0.68rem] font-light tracking-[0.22em] text-muted-foreground uppercase transition-opacity duration-700 ${touched ? "opacity-0" : "opacity-100"}`}
        >
          Scroll or pinch to zoom · Drag to explore
        </p>

        <div
          role="group"
          aria-label="Moon phase"
          className="pointer-events-auto flex rounded-full border border-border bg-glass p-1 backdrop-blur-md"
        >
          <PhaseButton active={phase === "full"} onClick={() => choosePhase("full")} label="Full Moon">
            <circle cx="8" cy="8" r="6.5" fill="currentColor" />
          </PhaseButton>
          <PhaseButton
            active={phase === "crescent"}
            onClick={() => choosePhase("crescent")}
            label="Crescent Moon"
          >
            <circle cx="8" cy="8" r="6.5" fill="currentColor" opacity="0.22" />
            <path d="M8 1.5a6.5 6.5 0 0 1 0 13 9 9 0 0 0 0-13Z" fill="currentColor" />
          </PhaseButton>
        </div>

        <div className="pointer-events-auto flex items-center gap-3">
          <span className="min-w-24 rounded-full border border-border bg-glass px-4 py-2 text-center text-xs tracking-[0.18em] text-muted-foreground tabular-nums backdrop-blur-md">
            ZOOM {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => engineRef.current?.reset()}
            disabled={!moved}
            className="flex items-center gap-2 rounded-full border border-border bg-glass px-4 py-2 text-xs tracking-[0.18em] text-foreground uppercase backdrop-blur-md transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-45 disabled:hover:bg-glass"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset Zoom
          </button>
        </div>
      </div>
    </main>
  );
}

function PhaseButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs tracking-[0.16em] uppercase transition-all duration-500 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden sm:px-6 sm:text-sm ${
        active
          ? "bg-primary text-primary-foreground shadow-moonlight"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
        {children}
      </svg>
      {label}
    </button>
  );
}
