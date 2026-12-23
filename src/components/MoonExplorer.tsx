import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

import colorSmall from "@/assets/moon-globe-color-4096.webp.asset.json";
import colorLarge from "@/assets/moon-globe-color-8192.webp.asset.json";
import normalMap from "@/assets/moon-globe-normal-4096.webp.asset.json";
import { FullMoon2D, type MoonEngine } from "@/components/FullMoon2D";
import { Starfield } from "@/components/Starfield";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 12;
const SMOOTH_MS = 70;
const IDLE_SPIN = 0.035; // radians per second, until the first touch

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type MoonView = "3d" | "2d";

const VIEWS: { id: MoonView; label: string }[] = [
  { id: "3d", label: "3D Moon" },
  { id: "2d", label: "2D Full Moon" },
];

type Props = { view: MoonView; onViewChange: (view: MoonView) => void };

export function MoonExplorer({ view, onViewChange }: Props) {
  const stageRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MoonEngine | null>(null);
  const [zoom, setZoom] = useState(1);
  const [moved, setMoved] = useState(false);
  const [ready, setReady] = useState(false);
  const [touched, setTouched] = useState(false);

  const switchView = (next: MoonView) => {
    if (next === view) return;
    setZoom(1);
    setMoved(false);
    setReady(false);
    onViewChange(next);
  };

  useEffect(() => {
    if (view !== "3d") return;
    const stage = stageRef.current;
    const mount = mountRef.current;
    if (!stage || !mount) return;

    let cancelled = false;
    let dispose = () => {};

    (async () => {
      const THREE = await import("three");
      if (cancelled) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch (error) {
        console.error(error);
        return;
      }
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const canvas = renderer.domElement;
      canvas.className = "absolute inset-0 h-full w-full";
      mount.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
      camera.position.set(0, 0, 3000);

      // Sunlight comes from just beside the telescope: the whole face is lit,
      // with enough slant to show the curve of the globe and the crater walls.
      const sun = new THREE.DirectionalLight(0xfff6e8, 3.3);
      sun.position.set(0.42, 0.34, 1);
      scene.add(sun);
      scene.add(new THREE.AmbientLight(0xbfd0ff, 0.42));

      const body = new THREE.Group();
      scene.add(body);

      const material = new THREE.MeshStandardMaterial({
        color: 0x202024,
        roughness: 1,
        metalness: 0,
      });
      const geometry = new THREE.SphereGeometry(1, 256, 128);
      const moon = new THREE.Mesh(geometry, material);
      body.add(moon);

      // Soft moonlight around the globe
      const haloCanvas = document.createElement("canvas");
      haloCanvas.width = 512;
      haloCanvas.height = 512;
      const hctx = haloCanvas.getContext("2d");
      if (hctx) {
        const g = hctx.createRadialGradient(256, 256, 256 * 0.44, 256, 256, 256);
        g.addColorStop(0, "rgba(205,218,255,0.3)");
        g.addColorStop(0.3, "rgba(150,175,255,0.1)");
        g.addColorStop(1, "rgba(120,150,255,0)");
        hctx.fillStyle = g;
        hctx.fillRect(0, 0, 512, 512);
      }
      const haloTexture = new THREE.CanvasTexture(haloCanvas);
      haloTexture.colorSpace = THREE.SRGBColorSpace;
      const haloMaterial = new THREE.MeshBasicMaterial({
        map: haloTexture,
        transparent: true,
        depthWrite: false,
      });
      const haloGeometry = new THREE.PlaneGeometry(4.2, 4.2);
      const halo = new THREE.Mesh(haloGeometry, haloMaterial);
      halo.position.z = -1.5;
      body.add(halo);

      // The near side (longitude 0) faces the viewer
      const home = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
      const AXIS_X = new THREE.Vector3(1, 0, 0);
      const AXIS_Y = new THREE.Vector3(0, 1, 0);
      const step = new THREE.Quaternion();

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const s = {
        w: 0,
        h: 0,
        baseR: 100,
        zoom: 1,
        tZoom: 1,
        q: home.clone(),
        tq: home.clone(),
        spinning: !reduceMotion,
        dirty: true,
        last: 0,
        shownZoom: 1,
        shownMoved: false,
        drawn: false,
        hasTexture: false,
      };

      const resize = () => {
        const rect = stage.getBoundingClientRect();
        s.w = rect.width;
        s.h = rect.height;
        const coarse = window.matchMedia("(pointer: coarse)").matches;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
        renderer.setSize(s.w, s.h, false);
        camera.left = -s.w / 2;
        camera.right = s.w / 2;
        camera.top = s.h / 2;
        camera.bottom = -s.h / 2;
        s.baseR = Math.min(s.w * 0.4, s.h * 0.3, 380);
        body.scale.setScalar(s.baseR);
        s.dirty = true;
      };

      // dx, dy in screen pixels: the surface follows the pointer
      const rotateBy = (dx: number, dy: number) => {
        const r = s.baseR * s.tZoom;
        step.setFromAxisAngle(AXIS_Y, dx / r);
        s.tq.premultiply(step);
        step.setFromAxisAngle(AXIS_X, dy / r);
        s.tq.premultiply(step);
        s.tq.normalize();
        s.dirty = true;
      };

      // px, py are measured from the centre of the stage
      const zoomAt = (px: number, py: number, nextZoom: number) => {
        const next = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
        const k = next / s.tZoom;
        if (k === 1) return;
        const onGlobe = Math.hypot(px, py) < s.baseR * s.tZoom * 0.9;
        s.tZoom = next;
        // Turn the globe a little so the spot under the pointer stays put
        if (onGlobe) rotateBy(-px * (k - 1), -py * (k - 1));
        s.dirty = true;
      };

      const interact = () => {
        s.spinning = false;
        setTouched(true);
      };

      let raf = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(64, now - (s.last || now));
        s.last = now;

        if (s.spinning) {
          step.setFromAxisAngle(AXIS_Y, (IDLE_SPIN * dt) / 1000);
          s.tq.premultiply(step);
          s.dirty = true;
        }

        const f = 1 - Math.exp(-dt / SMOOTH_MS);
        const dz = s.tZoom - s.zoom;
        const turn = s.q.angleTo(s.tq);
        if (Math.abs(dz) > s.zoom * 0.0005 || turn > 0.00002) {
          s.zoom += dz * f;
          s.q.slerp(s.tq, f);
          s.dirty = true;
        } else if (dz !== 0 || turn !== 0) {
          s.zoom = s.tZoom;
          s.q.copy(s.tq);
          s.dirty = true;
        }

        if (!s.dirty) return;
        s.dirty = false;
        moon.quaternion.copy(s.q);
        camera.zoom = s.zoom;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        if (s.hasTexture && !s.drawn) {
          s.drawn = true;
          mount.setAttribute("data-scene-ready", "true");
          setReady(true);
        }
        const shown = Math.round(s.zoom * 10) / 10;
        if (shown !== s.shownZoom) {
          s.shownZoom = shown;
          setZoom(shown);
        }
        const isMoved = Math.abs(s.tZoom - 1) > 0.01 || s.tq.angleTo(home) > 0.01;
        if (isMoved !== s.shownMoved) {
          s.shownMoved = isMoved;
          setMoved(isMoved);
        }
      };

      // --- Input -------------------------------------------------------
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
        interact();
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
        interact();
      };

      const onPointerMove = (e: PointerEvent) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const cur = local(e.clientX, e.clientY);
        pointers.set(e.pointerId, cur);
        if (pointers.size === 1) {
          rotateBy(cur.x - prev.x, cur.y - prev.y);
          return;
        }
        const pinch = pinchState();
        if (!pinch || pinchDist <= 0) return;
        zoomAt(pinch.mid.x, pinch.mid.y, s.tZoom * (pinch.dist / pinchDist));
        rotateBy(pinch.mid.x - pinchMid.x, pinch.mid.y - pinchMid.y);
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
        interact();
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
          s.spinning = false;
          s.tZoom = 1;
          s.tq.copy(home);
          s.dirty = true;
        },
      };

      // --- Surface maps: quick first view, then a sharper one ------------
      const loader = new THREE.TextureLoader();
      const textures: import("three").Texture[] = [haloTexture];
      const prepare = (texture: import("three").Texture, isColor: boolean) => {
        if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
        textures.push(texture);
        return texture;
      };
      const sharpCapable =
        renderer.capabilities.maxTextureSize >= 8192 &&
        window.matchMedia("(pointer: fine)").matches &&
        !(
          "deviceMemory" in navigator &&
          typeof navigator.deviceMemory === "number" &&
          navigator.deviceMemory < 4
        );
      (async () => {
        try {
          const [color, normal] = await Promise.all([
            loader.loadAsync(colorSmall.url),
            loader.loadAsync(normalMap.url),
          ]);
          if (cancelled) return;
          material.map = prepare(color, true);
          material.normalMap = prepare(normal, false);
          material.normalScale.set(1.15, 1.15);
          material.color.set(0xffffff);
          material.needsUpdate = true;
          s.hasTexture = true;
          s.dirty = true;
          if (!sharpCapable) return;
          const sharp = await loader.loadAsync(colorLarge.url);
          if (cancelled) return;
          material.map = prepare(sharp, true);
          color.dispose();
          s.dirty = true;
        } catch (error) {
          console.error(error);
        }
      })();

      dispose = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        stage.removeEventListener("wheel", onWheel);
        mount.removeEventListener("pointerdown", onPointerDown);
        mount.removeEventListener("pointermove", onPointerMove);
        mount.removeEventListener("pointerup", onPointerUp);
        mount.removeEventListener("pointercancel", onPointerUp);
        mount.removeEventListener("dblclick", onDoubleClick);
        engineRef.current = null;
        textures.forEach((t) => t.dispose());
        geometry.dispose();
        haloGeometry.dispose();
        material.dispose();
        haloMaterial.dispose();
        renderer.dispose();
        canvas.remove();
        mount.removeAttribute("data-scene-ready");
      };
      if (cancelled) dispose();
    })();

    return () => {
      cancelled = true;
      dispose();
    };
  }, [view]);

  return (
    <main
      ref={stageRef}
      className="fixed inset-0 overflow-hidden select-none"
      style={{ background: "var(--gradient-sky)" }}
    >
      <Starfield />

      {view === "3d" ? (
        <div
          key="3d"
          ref={mountRef}
          role="img"
          aria-label="The full Moon, a 3D globe you can turn"
          className={`absolute inset-0 cursor-grab touch-none transition-opacity duration-1000 active:cursor-grabbing ${ready ? "opacity-100" : "opacity-0"}`}
        />
      ) : (
        <div
          key="2d"
          className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}
        >
          <FullMoon2D
            engineRef={engineRef}
            onZoom={setZoom}
            onMoved={setMoved}
            onReady={setReady}
            onTouched={setTouched}
          />
        </div>
      )}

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
          {view === "3d"
            ? "Scroll or pinch to zoom · Drag to turn the Moon"
            : "Scroll or pinch to zoom · Drag to look around"}
        </p>

        <div
          role="group"
          aria-label="Moon view"
          className="pointer-events-auto flex items-center gap-1 rounded-full border border-border bg-glass p-1 backdrop-blur-md"
        >
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => switchView(v.id)}
              className={`rounded-full px-4 py-1.5 text-xs tracking-[0.18em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden ${
                view === v.id
                  ? "bg-primary text-primary-foreground shadow-moonlight"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {v.label}
            </button>
          ))}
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
