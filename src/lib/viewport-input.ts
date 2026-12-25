import type { RefObject } from "react";

import type { SceneTelemetry, ViewPreset } from "@/lib/view-defaults";

export type MoonView = "3d" | "2d" | "earth" | "explore";

export type MoonEngine = {
  reset: () => void;
  getSnapshot: () => SceneTelemetry;
  applyDefault: (preset: ViewPreset | null) => void;
};

export type ObservatorySceneProps = {
  engineRef: RefObject<MoonEngine | null>;
  onZoom: (zoom: number) => void;
  onMoved: (moved: boolean) => void;
  onReady: (ready: boolean) => void;
  onTouched: (touched: boolean) => void;
};

export type Point2D = { x: number; y: number };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type ViewportInputOptions = {
  stage: HTMLElement;
  mount: HTMLElement;
  onInteract: () => void;
  onDrag: (dx: number, dy: number) => void;
  onWheelZoom: (centerOffset: Point2D, factor: number) => void;
  onPinch: (midOffset: Point2D, scale: number, panDx: number, panDy: number) => void;
  onDoubleClick: (centerOffset: Point2D) => void;
};

/**
 * Attaches unified mouse wheel, pointer drag, multi-touch pinch, and double-click
 * handlers using stage-centered pixel coordinates. Returns a cleanup function.
 */
export function attachViewportInput({
  stage,
  mount,
  onInteract,
  onDrag,
  onWheelZoom,
  onPinch,
  onDoubleClick,
}: ViewportInputOptions) {
  const local = (clientX: number, clientY: number): Point2D => {
    const rect = stage.getBoundingClientRect();
    return {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
  };

  const pointers = new Map<number, Point2D>();
  let pinchDist = 0;
  let pinchMid: Point2D = { x: 0, y: 0 };

  const getPinchState = () => {
    const pts = [...pointers.values()];
    const a = pts[0];
    const b = pts[1];
    if (!a || !b) return null;
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    const intensity = e.ctrlKey ? 0.01 : 0.0016;
    onInteract();
    onWheelZoom(local(e.clientX, e.clientY), Math.exp(-dy * intensity));
  };

  const handlePointerDown = (e: PointerEvent) => {
    mount.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e.clientX, e.clientY));
    const pinch = getPinchState();
    if (pinch) {
      pinchDist = pinch.dist;
      pinchMid = pinch.mid;
    }
    onInteract();
  };

  const handlePointerMove = (e: PointerEvent) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = local(e.clientX, e.clientY);
    pointers.set(e.pointerId, cur);
    if (pointers.size === 1) {
      onDrag(cur.x - prev.x, cur.y - prev.y);
      return;
    }
    const pinch = getPinchState();
    if (!pinch || pinchDist <= 0) return;
    onPinch(pinch.mid, pinch.dist / pinchDist, pinch.mid.x - pinchMid.x, pinch.mid.y - pinchMid.y);
    pinchDist = pinch.dist;
    pinchMid = pinch.mid;
  };

  const handlePointerUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    const pinch = getPinchState();
    if (pinch) {
      pinchDist = pinch.dist;
      pinchMid = pinch.mid;
    }
  };

  const handleDoubleClick = (e: MouseEvent) => {
    onInteract();
    onDoubleClick(local(e.clientX, e.clientY));
  };

  stage.addEventListener("wheel", handleWheel, { passive: false });
  mount.addEventListener("pointerdown", handlePointerDown);
  mount.addEventListener("pointermove", handlePointerMove);
  mount.addEventListener("pointerup", handlePointerUp);
  mount.addEventListener("pointercancel", handlePointerUp);
  mount.addEventListener("dblclick", handleDoubleClick);

  return () => {
    stage.removeEventListener("wheel", handleWheel);
    mount.removeEventListener("pointerdown", handlePointerDown);
    mount.removeEventListener("pointermove", handlePointerMove);
    mount.removeEventListener("pointerup", handlePointerUp);
    mount.removeEventListener("pointercancel", handlePointerUp);
    mount.removeEventListener("dblclick", handleDoubleClick);
  };
}
