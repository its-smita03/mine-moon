import { useEffect, useRef, type RefObject } from "react";

import discSmall from "@/assets/full-moon-disc-1536.webp.asset.json";
import discLarge from "@/assets/full-moon-disc-3072.webp.asset.json";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 12;
const SMOOTH_MS = 70;
const DISC_PAD = 1.012; // the image keeps a thin clear margin around the disc
const GLOW_SPREAD = 2.4; // glow radius, in Moon radii

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type MoonEngine = { reset: () => void };

type Props = {
  engineRef: RefObject<MoonEngine | null>;
  onZoom: (zoom: number) => void;
  onMoved: (moved: boolean) => void;
  onReady: (ready: boolean) => void;
  onTouched: (touched: boolean) => void;
};

/**
 * The full Moon as the eye sees it from Earth: a flat, still disc that never
 * turns. Zoom looks closer; dragging only slides the view once zoomed in.
 */
export function FullMoon2D({ engineRef, onZoom, onMoved, onReady, onTouched }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    const canvas = canvasRef.current;
    const glow = glowRef.current;
    const stage = mount?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!mount || !canvas || !glow || !stage || !ctx) return;

    let cancelled = false;
    let image: HTMLImageElement | null = null;

    const s = {
      w: 0,
      h: 0,
      dpr: 1,
      baseR: 100,
      zoom: 1,
      tZoom: 1,
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      dirty: true,
      last: 0,
      shownZoom: 1,
      shownMoved: false,
      drawn: false,
    };

    // The view can slide only as far as the zoom has pushed the disc past its
    // resting size, so at 1× the Moon stays exactly in the middle of the sky.
    const clampPan = () => {
      const limit = Math.max(0, s.baseR * (s.tZoom - 1));
      const d = Math.hypot(s.tx, s.ty);
      if (d > limit) {
        const k = d === 0 ? 0 : limit / d;
        s.tx *= k;
        s.ty *= k;
      }
    };

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      s.w = rect.width;
      s.h = rect.height;
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(s.w * s.dpr);
      canvas.height = Math.round(s.h * s.dpr);
      s.baseR = Math.min(s.w * 0.4, s.h * 0.3, 380);
      const glowSize = s.baseR * 2 * GLOW_SPREAD;
      glow.style.width = `${glowSize}px`;
      glow.style.height = `${glowSize}px`;
      glow.style.marginLeft = `${-glowSize / 2}px`;
      glow.style.marginTop = `${-glowSize / 2}px`;
      clampPan();
      s.dirty = true;
    };

    const panBy = (dx: number, dy: number) => {
      s.tx += dx;
      s.ty += dy;
      clampPan();
      s.dirty = true;
    };

    // px, py are measured from the centre of the stage
    const zoomAt = (px: number, py: number, nextZoom: number) => {
      const next = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
      const k = next / s.tZoom;
      if (k === 1) return;
      // Keep the spot under the pointer where it is
      s.tx = px - (px - s.tx) * k;
      s.ty = py - (py - s.ty) * k;
      s.tZoom = next;
      clampPan();
      s.dirty = true;
    };

    const draw = () => {
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      glow.style.transform = `translate(${s.x}px, ${s.y}px) scale(${s.zoom})`;
      if (!image) return;
      const half = s.baseR * s.zoom * DISC_PAD;
      const size = half * 2;
      const left = s.w / 2 + s.x - half;
      const top = s.h / 2 + s.y - half;
      // Draw only the part of the disc that is on screen
      const x0 = Math.max(0, left);
      const y0 = Math.max(0, top);
      const x1 = Math.min(s.w, left + size);
      const y1 = Math.min(s.h, top + size);
      if (x1 <= x0 || y1 <= y0) return;
      const k = image.naturalWidth / size;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        image,
        (x0 - left) * k,
        (y0 - top) * k,
        (x1 - x0) * k,
        (y1 - y0) * k,
        x0,
        y0,
        x1 - x0,
        y1 - y0,
      );
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - (s.last || now));
      s.last = now;

      const f = 1 - Math.exp(-dt / SMOOTH_MS);
      const dz = s.tZoom - s.zoom;
      const dx = s.tx - s.x;
      const dy = s.ty - s.y;
      if (Math.abs(dz) > s.zoom * 0.0005 || Math.hypot(dx, dy) > 0.05) {
        s.zoom += dz * f;
        s.x += dx * f;
        s.y += dy * f;
        s.dirty = true;
      } else if (dz !== 0 || dx !== 0 || dy !== 0) {
        s.zoom = s.tZoom;
        s.x = s.tx;
        s.y = s.ty;
        s.dirty = true;
      }

      if (!s.dirty) return;
      s.dirty = false;
      draw();

      if (image && !s.drawn) {
        s.drawn = true;
        mount.setAttribute("data-scene-ready", "true");
        onReady(true);
      }
      const shown = Math.round(s.zoom * 10) / 10;
      if (shown !== s.shownZoom) {
        s.shownZoom = shown;
        onZoom(shown);
      }
      const isMoved = Math.abs(s.tZoom - 1) > 0.01 || Math.hypot(s.tx, s.ty) > 0.5;
      if (isMoved !== s.shownMoved) {
        s.shownMoved = isMoved;
        onMoved(isMoved);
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
      onTouched(true);
      zoomAt(p.x, p.y, s.tZoom * Math.exp(-dy * intensity));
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
      mount.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e.clientX, e.clientY));
      const pinch = pinchState();
      if (pinch) {
        pinchDist = pinch.dist;
        pinchMid = pinch.mid;
      }
      onTouched(true);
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
      zoomAt(pinch.mid.x, pinch.mid.y, s.tZoom * (pinch.dist / pinchDist));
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
      onTouched(true);
      zoomAt(p.x, p.y, s.tZoom * 2);
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    mount.addEventListener("pointerdown", onPointerDown);
    mount.addEventListener("pointermove", onPointerMove);
    mount.addEventListener("pointerup", onPointerUp);
    mount.addEventListener("pointercancel", onPointerUp);
    mount.addEventListener("dblclick", onDoubleClick);
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    resize();
    raf = requestAnimationFrame(frame);

    engineRef.current = {
      reset: () => {
        s.tZoom = 1;
        s.tx = 0;
        s.ty = 0;
        s.dirty = true;
      },
    };

    // --- Surface image: quick first view, then a sharper one --------------
    const load = async (url: string) => {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    };
    const sharpCapable = !(
      "deviceMemory" in navigator &&
      typeof navigator.deviceMemory === "number" &&
      navigator.deviceMemory < 4
    );
    (async () => {
      try {
        const small = await load(discSmall.url);
        if (cancelled) return;
        image = small;
        s.dirty = true;
        if (!sharpCapable) return;
        const large = await load(discLarge.url);
        if (cancelled) return;
        image = large;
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
      mount.removeEventListener("pointerdown", onPointerDown);
      mount.removeEventListener("pointermove", onPointerMove);
      mount.removeEventListener("pointerup", onPointerUp);
      mount.removeEventListener("pointercancel", onPointerUp);
      mount.removeEventListener("dblclick", onDoubleClick);
      mount.removeAttribute("data-scene-ready");
      engineRef.current = null;
      image = null;
    };
  }, [engineRef, onZoom, onMoved, onReady, onTouched]);

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="The full Moon as seen from Earth on a Purnima night"
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
    >
      <div ref={glowRef} className="pointer-events-none absolute top-1/2 left-1/2">
        <div
          className="moon-glow h-full w-full rounded-full"
          style={{ background: "var(--gradient-moonlight)" }}
        />
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
