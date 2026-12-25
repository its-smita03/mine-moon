import { useEffect, useRef } from "react";

import { TEXTURES, supportsHighResTextures } from "@/lib/textures";
import {
  formatVec3,
  getSavedViewDefault,
  type Moon2DPreset,
  type ViewPreset,
} from "@/lib/view-defaults";
import { attachViewportInput, clamp, type ObservatorySceneProps } from "@/lib/viewport-input";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 12;
const SMOOTH_MS = 70;
const DISC_PAD = 1.012; // keeps a thin clear margin around the disc
const GLOW_SPREAD = 2.4; // glow radius, in Moon radii

/**
 * The full Moon as the eye sees it from Earth: a flat, still disc that never
 * turns. Zoom looks closer; dragging only slides the view once zoomed in.
 */
export function FullMoon2D({
  engineRef,
  onZoom,
  onMoved,
  onReady,
  onTouched,
}: ObservatorySceneProps) {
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

    const saved = getSavedViewDefault("2d");
    let homeZoom = saved ? clamp(saved.zoom, MIN_ZOOM, MAX_ZOOM) : 1;
    let homeOffset: [number, number] = saved ? [...saved.offsetRatio] : [0, 0];

    const s = {
      w: 0,
      h: 0,
      dpr: 1,
      baseR: 100,
      zoom: homeZoom,
      tZoom: homeZoom,
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      initializedPan: false,
      dirty: true,
      last: 0,
      shownZoom: -1,
      shownMoved: false,
      drawn: false,
    };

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
      if (!s.initializedPan) {
        s.initializedPan = true;
        s.tx = homeOffset[0] * s.baseR;
        s.ty = homeOffset[1] * s.baseR;
        s.x = s.tx;
        s.y = s.ty;
      }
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

    const zoomAt = (px: number, py: number, nextZoom: number) => {
      const next = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
      const k = next / s.tZoom;
      if (k === 1) return;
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
      const homePxX = homeOffset[0] * s.baseR;
      const homePxY = homeOffset[1] * s.baseR;
      const isMoved =
        Math.abs(s.tZoom - homeZoom) > 0.01 || Math.hypot(s.tx - homePxX, s.ty - homePxY) > 0.5;
      if (isMoved !== s.shownMoved) {
        s.shownMoved = isMoved;
        onMoved(isMoved);
      }
    };

    const detachInput = attachViewportInput({
      stage,
      mount,
      onInteract: () => onTouched(true),
      onDrag: panBy,
      onWheelZoom: (p, factor) => zoomAt(p.x, p.y, s.tZoom * factor),
      onPinch: (mid, scale, panDx, panDy) => {
        zoomAt(mid.x, mid.y, s.tZoom * scale);
        panBy(panDx, panDy);
      },
      onDoubleClick: (p) => zoomAt(p.x, p.y, s.tZoom * 2),
    });

    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    resize();
    raf = requestAnimationFrame(frame);

    engineRef.current = {
      reset: () => {
        s.tZoom = homeZoom;
        s.tx = homeOffset[0] * s.baseR;
        s.ty = homeOffset[1] * s.baseR;
        s.dirty = true;
      },
      getSnapshot: () => {
        const r = s.baseR || 1;
        const rx = Number((s.tx / r).toFixed(3));
        const ry = Number((s.ty / r).toFixed(3));
        const position: [number, number, number] = [rx, ry, 0];
        const direction: [number, number, number] = [0, 0, -1];
        const preset: Moon2DPreset = {
          view: "2d",
          zoom: Number(s.tZoom.toFixed(3)),
          offsetRatio: [rx, ry],
        };
        return {
          view: "2d",
          zoom: Number(s.zoom.toFixed(2)),
          position,
          direction,
          details: [
            { label: "Pan Offset", value: `${s.tx.toFixed(0)}px, ${s.ty.toFixed(0)}px` },
            { label: "Position (R)", value: formatVec3(position, 3) },
            { label: "Direction", value: formatVec3(direction, 0) },
          ],
          preset,
        };
      },
      applyDefault: (preset: ViewPreset | null) => {
        if (preset && preset.view === "2d") {
          homeZoom = clamp(preset.zoom, MIN_ZOOM, MAX_ZOOM);
          homeOffset = [...preset.offsetRatio];
        } else {
          homeZoom = 1;
          homeOffset = [0, 0];
        }
        s.dirty = true;
      },
    };

    const load = async (url: string) => {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    };
    const sharpCapable = supportsHighResTextures();

    (async () => {
      try {
        const small = await load(TEXTURES.moonDisc.small);
        if (cancelled) return;
        image = small;
        s.dirty = true;
        if (!sharpCapable) return;
        const large = await load(TEXTURES.moonDisc.large);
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
      detachInput();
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
