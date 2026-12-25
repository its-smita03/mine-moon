import { useEffect, useRef } from "react";

import {
  TEXTURES,
  createRadialHaloTexture,
  prepareSphereTexture,
  supportsDesktop8K,
} from "@/lib/textures";
import {
  formatVec3,
  getSavedViewDefault,
  type Moon3DPreset,
  type ViewPreset,
} from "@/lib/view-defaults";
import { attachViewportInput, clamp, type ObservatorySceneProps } from "@/lib/viewport-input";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 12;
const SMOOTH_MS = 70;
const IDLE_SPIN = 0.035; // radians per second, until the first touch

/**
 * Interactive 3D Moon globe using an orthographic camera and NASA LRO textures.
 */
export function MoonGlobe3D({
  engineRef,
  onZoom,
  onMoved,
  onReady,
  onTouched,
}: ObservatorySceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    const stage = mount?.parentElement;
    if (!mount || !stage) return;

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

      const textures: import("three").Texture[] = [];
      const haloTexture = createRadialHaloTexture(
        THREE,
        512,
        0.44,
        [
          [0, "rgba(205,218,255,0.3)"],
          [0.3, "rgba(150,175,255,0.1)"],
          [1, "rgba(120,150,255,0)"],
        ],
        textures,
      );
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
      const AXIS_X = new THREE.Vector3(1, 0, 0);
      const AXIS_Y = new THREE.Vector3(0, 1, 0);
      const factoryHome = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, -Math.PI / 2);

      const saved = getSavedViewDefault("3d");
      let homeZoom = saved ? clamp(saved.zoom, MIN_ZOOM, MAX_ZOOM) : 1;
      const homeQuat = saved
        ? new THREE.Quaternion(...saved.quaternion).normalize()
        : factoryHome.clone();

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const s = {
        w: 0,
        h: 0,
        baseR: 100,
        zoom: homeZoom,
        tZoom: homeZoom,
        q: homeQuat.clone(),
        tq: homeQuat.clone(),
        spinning: !reduceMotion && !saved,
        dirty: true,
        last: 0,
        shownZoom: -1,
        shownMoved: false,
        drawn: false,
        hasTexture: false,
      };
      const invQuat = new THREE.Quaternion();
      const facingVec = new THREE.Vector3();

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

      const rotateBy = (dx: number, dy: number) => {
        const r = s.baseR * s.tZoom;
        step.setFromAxisAngle(AXIS_Y, dx / r);
        s.tq.premultiply(step);
        step.setFromAxisAngle(AXIS_X, dy / r);
        s.tq.premultiply(step);
        s.tq.normalize();
        s.dirty = true;
      };

      const zoomAt = (px: number, py: number, nextZoom: number) => {
        const next = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
        const k = next / s.tZoom;
        if (k === 1) return;
        const onGlobe = Math.hypot(px, py) < s.baseR * s.tZoom * 0.9;
        s.tZoom = next;
        if (onGlobe) rotateBy(-px * (k - 1), -py * (k - 1));
        s.dirty = true;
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
          onReady(true);
        }
        const shown = Math.round(s.zoom * 10) / 10;
        if (shown !== s.shownZoom) {
          s.shownZoom = shown;
          onZoom(shown);
        }
        const isMoved = Math.abs(s.tZoom - homeZoom) > 0.01 || s.tq.angleTo(homeQuat) > 0.01;
        if (isMoved !== s.shownMoved) {
          s.shownMoved = isMoved;
          onMoved(isMoved);
        }
      };

      const step = new THREE.Quaternion();

      const detachInput = attachViewportInput({
        stage,
        mount,
        onInteract: () => {
          s.spinning = false;
          onTouched(true);
        },
        onDrag: rotateBy,
        onWheelZoom: (p, factor) => zoomAt(p.x, p.y, s.tZoom * factor),
        onPinch: (mid, scale, panDx, panDy) => {
          zoomAt(mid.x, mid.y, s.tZoom * scale);
          rotateBy(panDx, panDy);
        },
        onDoubleClick: (p) => zoomAt(p.x, p.y, s.tZoom * 2),
      });

      const observer = new ResizeObserver(resize);
      observer.observe(stage);

      resize();
      raf = requestAnimationFrame(frame);

      engineRef.current = {
        reset: () => {
          s.spinning = false;
          s.tZoom = homeZoom;
          s.tq.copy(homeQuat);
          s.dirty = true;
        },
        getSnapshot: () => {
          invQuat.copy(s.q).invert();
          facingVec.set(0, 0, 1).applyQuaternion(invQuat).normalize();
          const latDeg = (Math.asin(clamp(facingVec.y, -1, 1)) * 180) / Math.PI;
          const lonDeg = (Math.atan2(-facingVec.z, facingVec.x) * 180) / Math.PI;
          const position: [number, number, number] = [0, 0, 3000];
          const direction: [number, number, number] = [
            Number(facingVec.x.toFixed(3)),
            Number(facingVec.y.toFixed(3)),
            Number(facingVec.z.toFixed(3)),
          ];
          const preset: Moon3DPreset = {
            view: "3d",
            zoom: Number(s.tZoom.toFixed(3)),
            quaternion: [
              Number(s.tq.x.toFixed(5)),
              Number(s.tq.y.toFixed(5)),
              Number(s.tq.z.toFixed(5)),
              Number(s.tq.w.toFixed(5)),
            ],
          };
          return {
            view: "3d",
            zoom: Number(s.zoom.toFixed(2)),
            position,
            direction,
            details: [
              { label: "Facing", value: `${latDeg.toFixed(1)}° lat, ${lonDeg.toFixed(1)}° lon` },
              { label: "Direction", value: formatVec3(direction, 3) },
              { label: "Camera Pos", value: formatVec3(position, 0) },
            ],
            preset,
          };
        },
        applyDefault: (preset: ViewPreset | null) => {
          if (preset && preset.view === "3d") {
            homeZoom = clamp(preset.zoom, MIN_ZOOM, MAX_ZOOM);
            homeQuat.set(...preset.quaternion).normalize();
            s.spinning = false;
          } else {
            homeZoom = 1;
            homeQuat.copy(factoryHome);
          }
          s.dirty = true;
        },
      };

      const loader = new THREE.TextureLoader();
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const sharpCapable = supportsDesktop8K(renderer.capabilities.maxTextureSize);

      (async () => {
        try {
          const [color, normal] = await Promise.all([
            loader.loadAsync(TEXTURES.moon.colorSmall),
            loader.loadAsync(TEXTURES.moon.normal),
          ]);
          if (cancelled) return;
          material.map = prepareSphereTexture(THREE, color, true, maxAniso, textures);
          material.normalMap = prepareSphereTexture(THREE, normal, false, maxAniso, textures);
          material.normalScale.set(1.15, 1.15);
          material.color.set(0xffffff);
          material.needsUpdate = true;
          s.hasTexture = true;
          s.dirty = true;

          if (!sharpCapable) return;
          const sharp = await loader.loadAsync(TEXTURES.moon.colorLarge);
          if (cancelled) return;
          material.map = prepareSphereTexture(THREE, sharp, true, maxAniso, textures);
          color.dispose();
          s.dirty = true;
        } catch (error) {
          console.error(error);
        }
      })();

      dispose = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        detachInput();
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
  }, [engineRef, onZoom, onMoved, onReady, onTouched]);

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="The full Moon, a 3D globe you can turn"
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
    />
  );
}
