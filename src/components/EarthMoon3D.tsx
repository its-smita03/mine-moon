import { useEffect, useRef } from "react";

import {
  TEXTURES,
  createRadialHaloTexture,
  prepareSphereTexture,
  supportsDesktop8K,
  supportsHighResTextures,
} from "@/lib/textures";
import {
  formatVec3,
  getSavedViewDefault,
  radToDeg,
  type EarthPreset,
  type ViewPreset,
} from "@/lib/view-defaults";
import { attachViewportInput, clamp, type ObservatorySceneProps } from "@/lib/viewport-input";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 4.2;
const SMOOTH_MS = 75;

const EARTH_RADIUS = 1;
const MOON_RADIUS = 0.29;
const EARTH_AXIAL_TILT = (23.44 * Math.PI) / 180;
const EARTH_SPIN_RAD_S = 0.14;
const CLOUD_DRIFT_RAD_S = 0.028;
const MOON_ORBIT_RAD_S = 0.38;
const ORBIT_TILT_X = 0.23;

const DEFAULT_ZOOM = 1.377;
const DEFAULT_YAW = -4.7624;
const DEFAULT_PITCH = 0.2605;
const DEFAULT_EARTH_ROT = 1.0194;
const DEFAULT_ORBIT_ANGLE = 5.4891;

/**
 * 3D Earth-Moon system using a perspective camera: Earth spins at the center
 * while the Moon sweeps around a tilted orbit, growing dramatically on its
 * front pass so it appears to come out of the screen on both PC and phone.
 */
export function EarthMoon3D({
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
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const canvas = renderer.domElement;
      canvas.className = "absolute inset-0 h-full w-full";
      mount.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 120);

      const sunDir = new THREE.Vector3(0.95, 0.36, 0.88).normalize();
      const sun = new THREE.DirectionalLight(0xfff6e8, 3.2);
      sun.position.copy(sunDir).multiplyScalar(18);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 36;
      sun.shadow.camera.left = -4.5;
      sun.shadow.camera.right = 4.5;
      sun.shadow.camera.top = 4.5;
      sun.shadow.camera.bottom = -4.5;
      sun.shadow.normalBias = 0.025;
      scene.add(sun);

      // Cool Earthshine / starlight fill keeps foreground Moon craters crisp
      scene.add(new THREE.AmbientLight(0x9eb8ff, 0.48));
      const earthshineFill = new THREE.DirectionalLight(0x6d96ff, 0.42);
      earthshineFill.position.set(-0.6, -0.25, 1.0).normalize().multiplyScalar(12);
      scene.add(earthshineFill);

      // --- Earth Assembly ------------------------------------------------
      const earthSystem = new THREE.Group();
      earthSystem.rotation.z = EARTH_AXIAL_TILT;
      scene.add(earthSystem);

      const earthGeom = new THREE.SphereGeometry(EARTH_RADIUS, 256, 128);
      const earthMat = new THREE.MeshStandardMaterial({
        color: 0x16243d,
        roughness: 1,
        metalness: 0.08,
      });
      const earthMesh = new THREE.Mesh(earthGeom, earthMat);
      earthMesh.castShadow = true;
      earthMesh.receiveShadow = true;
      earthSystem.add(earthMesh);

      const nightMapUniform = { value: null as import("three").Texture | null };
      const hasNightMapUniform = { value: 0 };
      const nightGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.002, 128, 64);
      const nightMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        uniforms: {
          uNightMap: nightMapUniform,
          uSunDir: { value: sunDir.clone() },
          uHasMap: hasNightMapUniform,
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uNightMap;
          uniform vec3 uSunDir;
          uniform float uHasMap;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            if (uHasMap < 0.5) discard;
            float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
            float nightMask = smoothstep(0.08, -0.22, sunDot);
            vec3 lights = texture2D(uNightMap, vUv).rgb * nightMask * 1.15;
            float alpha = max(lights.r, max(lights.g, lights.b));
            gl_FragColor = vec4(lights, alpha);
          }
        `,
      });
      const nightMesh = new THREE.Mesh(nightGeom, nightMat);
      earthSystem.add(nightMesh);

      const cloudsGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.015, 128, 64);
      const cloudsMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        roughness: 0.92,
        metalness: 0,
        depthWrite: false,
      });
      const cloudsMesh = new THREE.Mesh(cloudsGeom, cloudsMat);
      cloudsMesh.receiveShadow = true;
      earthSystem.add(cloudsMesh);

      // Rayleigh blue atmospheric Fresnel rim glow (peaks at horizon, fades outward)
      const atmoGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.08, 96, 48);
      const atmoMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
        },
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 n = normalize(vWorldNormal);
            vec3 v = normalize(vViewDir);
            float horizon = clamp(dot(-n, v) * 2.45, 0.0, 1.0);
            float rim = pow(horizon, 2.5);
            float dayFade = smoothstep(-0.35, 0.45, dot(n, normalize(uSunDir)));
            float intensity = rim * (0.2 + 0.95 * dayFade);
            vec3 glowColor = mix(vec3(0.20, 0.48, 0.96), vec3(0.45, 0.78, 1.0), dayFade);
            gl_FragColor = vec4(glowColor * intensity, intensity * 0.85);
          }
        `,
      });
      scene.add(new THREE.Mesh(atmoGeom, atmoMat));

      const limbGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.017, 96, 48);
      const limbMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
        },
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 n = normalize(vWorldNormal);
            vec3 v = normalize(vViewDir);
            float fresnel = pow(1.0 - max(0.0, dot(n, v)), 4.2);
            float dayFade = smoothstep(-0.25, 0.5, dot(n, normalize(uSunDir)));
            float intensity = fresnel * (0.12 + 0.52 * dayFade);
            vec3 sky = mix(vec3(0.22, 0.50, 0.98), vec3(0.52, 0.82, 1.0), dayFade);
            gl_FragColor = vec4(sky * intensity, intensity);
          }
        `,
      });
      scene.add(new THREE.Mesh(limbGeom, limbMat));

      // --- Moon & Orbit Assembly -----------------------------------------
      const orbitGroup = new THREE.Group();
      orbitGroup.rotation.order = "ZXY";
      orbitGroup.rotation.x = ORBIT_TILT_X;
      scene.add(orbitGroup);

      const ORBIT_SEGMENTS = 160;
      const orbitRingGeom = new THREE.BufferGeometry();
      const ringPositions = new Float32Array(ORBIT_SEGMENTS * 3);
      orbitRingGeom.setAttribute("position", new THREE.BufferAttribute(ringPositions, 3));
      const orbitRingMat = new THREE.LineBasicMaterial({
        color: 0x9ab6ff,
        transparent: true,
        opacity: 0.16,
      });
      orbitGroup.add(new THREE.LineLoop(orbitRingGeom, orbitRingMat));

      const moonPivot = new THREE.Group();
      orbitGroup.add(moonPivot);

      const moonGeom = new THREE.SphereGeometry(MOON_RADIUS, 192, 96);
      const moonMat = new THREE.MeshStandardMaterial({
        color: 0x26262b,
        roughness: 1,
        metalness: 0,
      });
      const moonMesh = new THREE.Mesh(moonGeom, moonMat);
      moonMesh.castShadow = true;
      moonMesh.receiveShadow = true;
      moonMesh.rotation.y = -Math.PI / 2;
      moonPivot.add(moonMesh);

      const textures: import("three").Texture[] = [];
      const haloTex = createRadialHaloTexture(
        THREE,
        256,
        0.36,
        [
          [0, "rgba(210,224,255,0.24)"],
          [0.4, "rgba(155,180,255,0.08)"],
          [1, "rgba(120,150,255,0)"],
        ],
        textures,
      );
      const haloMat = new THREE.SpriteMaterial({
        map: haloTex,
        transparent: true,
        depthWrite: false,
      });
      const moonHalo = new THREE.Sprite(haloMat);
      moonHalo.scale.setScalar(MOON_RADIUS * 3.1);
      moonPivot.add(moonHalo);

      // --- Framing, State & Animation ------------------------------------
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const motionScale = reduceMotion ? 0.35 : 1;

      const saved = getSavedViewDefault("earth");
      let homeZoom = saved ? clamp(saved.zoom, MIN_ZOOM, MAX_ZOOM) : DEFAULT_ZOOM;
      let homeYaw = saved ? saved.yaw : DEFAULT_YAW;
      let homePitch = saved ? clamp(saved.pitch, -1.25, 1.25) : DEFAULT_PITCH;
      let homeEarthRot = saved ? saved.earthRot : DEFAULT_EARTH_ROT;
      let homeOrbitAngle = saved ? saved.orbitAngle : DEFAULT_ORBIT_ANGLE;

      const s = {
        w: 0,
        h: 0,
        orbitR: 2.85,
        baseCamDist: 6.4,
        zoom: homeZoom,
        tZoom: homeZoom,
        yaw: homeYaw,
        tYaw: homeYaw,
        pitch: homePitch,
        tPitch: homePitch,
        earthRot: homeEarthRot,
        cloudRot: homeEarthRot,
        orbitAngle: homeOrbitAngle,
        last: 0,
        shownZoom: -1,
        shownMoved: false,
        drawn: false,
        earthReady: false,
        moonReady: false,
      };

      const tmpEuler = new THREE.Euler(0, 0, 0, "ZXY");
      const tmpVec = new THREE.Vector3();
      const lookVec = new THREE.Vector3();
      const origin = new THREE.Vector3(0, 0, 0);

      const updateOrbitRing = (r: number) => {
        const attr = orbitRingGeom.getAttribute("position") as import("three").BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < ORBIT_SEGMENTS; i++) {
          const a = (i / ORBIT_SEGMENTS) * Math.PI * 2;
          arr[i * 3] = Math.sin(a) * r;
          arr[i * 3 + 1] = 0;
          arr[i * 3 + 2] = Math.cos(a) * r;
        }
        attr.needsUpdate = true;
      };

      const resize = () => {
        const rect = stage.getBoundingClientRect();
        s.w = Math.max(1, rect.width);
        s.h = Math.max(1, rect.height);
        const aspect = s.w / s.h;

        const coarse = window.matchMedia("(pointer: coarse)").matches;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
        renderer.setSize(s.w, s.h, false);

        const fov = aspect < 1 ? clamp(44 / Math.pow(aspect, 0.35), 44, 58) : 44;
        camera.fov = fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();

        const portraitBlend = clamp((1.15 - aspect) / (1.15 - 0.52), 0, 1);
        s.orbitR = 2.95 - portraitBlend * 0.55;
        const rollZ = 0.16 + portraitBlend * 0.72;
        orbitGroup.rotation.z = rollZ;
        updateOrbitRing(s.orbitR);

        const tanHalfV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
        const tanHalfH = tanHalfV * aspect;
        tmpEuler.set(ORBIT_TILT_X, 0, rollZ, "ZXY");

        let minDist = 6.2;
        const pad = MOON_RADIUS * 1.22;
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          tmpVec.set(Math.sin(a) * s.orbitR, 0, Math.cos(a) * s.orbitR).applyEuler(tmpEuler);
          const dx = tmpVec.z + (Math.abs(tmpVec.x) + pad) / (0.88 * tanHalfH);
          const dy = tmpVec.z + (Math.abs(tmpVec.y) + pad) / (0.76 * tanHalfV);
          if (dx > minDist) minDist = dx;
          if (dy > minDist) minDist = dy;
        }
        s.baseCamDist = minDist;
      };

      const rotateViewBy = (dx: number, dy: number) => {
        const scale = 2.8 / (Math.min(s.w, s.h) * Math.sqrt(s.tZoom));
        s.tYaw -= dx * scale;
        s.tPitch = clamp(s.tPitch + dy * scale, -1.25, 1.25);
      };

      let raf = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(64, now - (s.last || now));
        const dtSec = dt / 1000;
        s.last = now;

        s.earthRot += EARTH_SPIN_RAD_S * motionScale * dtSec;
        s.cloudRot += (EARTH_SPIN_RAD_S + CLOUD_DRIFT_RAD_S) * motionScale * dtSec;
        s.orbitAngle += MOON_ORBIT_RAD_S * motionScale * dtSec;

        earthMesh.rotation.y = s.earthRot;
        nightMesh.rotation.y = s.earthRot;
        cloudsMesh.rotation.y = s.cloudRot;

        moonPivot.position.set(
          Math.sin(s.orbitAngle) * s.orbitR,
          0,
          Math.cos(s.orbitAngle) * s.orbitR,
        );
        moonPivot.lookAt(origin);

        const f = 1 - Math.exp(-dt / SMOOTH_MS);
        s.zoom += (s.tZoom - s.zoom) * f;
        s.yaw += (s.tYaw - s.yaw) * f;
        s.pitch += (s.tPitch - s.pitch) * f;

        const dist = s.baseCamDist / s.zoom;
        const cosPitch = Math.cos(s.pitch);
        camera.position.set(
          dist * Math.sin(s.yaw) * cosPitch,
          dist * Math.sin(s.pitch),
          dist * Math.cos(s.yaw) * cosPitch,
        );
        camera.lookAt(origin);

        renderer.render(scene, camera);

        if (s.earthReady && s.moonReady && !s.drawn) {
          s.drawn = true;
          mount.setAttribute("data-scene-ready", "true");
          onReady(true);
        }

        const shown = Math.round(s.zoom * 10) / 10;
        if (shown !== s.shownZoom) {
          s.shownZoom = shown;
          onZoom(shown);
        }
        const isMoved =
          Math.abs(s.tZoom - homeZoom) > 0.01 ||
          Math.abs(s.tYaw - homeYaw) > 0.01 ||
          Math.abs(s.tPitch - homePitch) > 0.01;
        if (isMoved !== s.shownMoved) {
          s.shownMoved = isMoved;
          onMoved(isMoved);
        }
      };

      const detachInput = attachViewportInput({
        stage,
        mount,
        onInteract: () => onTouched(true),
        onDrag: rotateViewBy,
        onWheelZoom: (_p, factor) => {
          s.tZoom = clamp(s.tZoom * factor, MIN_ZOOM, MAX_ZOOM);
        },
        onPinch: (_mid, scale, panDx, panDy) => {
          s.tZoom = clamp(s.tZoom * scale, MIN_ZOOM, MAX_ZOOM);
          rotateViewBy(panDx, panDy);
        },
        onDoubleClick: () => {
          s.tZoom = clamp(s.tZoom * 1.8, MIN_ZOOM, MAX_ZOOM);
        },
      });

      const observer = new ResizeObserver(resize);
      observer.observe(stage);

      resize();
      raf = requestAnimationFrame(frame);

      engineRef.current = {
        reset: () => {
          s.tZoom = homeZoom;
          s.tYaw = homeYaw;
          s.tPitch = homePitch;
          s.earthRot = homeEarthRot;
          s.cloudRot = homeEarthRot;
          s.orbitAngle = homeOrbitAngle;
        },
        getSnapshot: () => {
          lookVec.copy(origin).sub(camera.position).normalize();
          const position: [number, number, number] = [
            Number(camera.position.x.toFixed(2)),
            Number(camera.position.y.toFixed(2)),
            Number(camera.position.z.toFixed(2)),
          ];
          const direction: [number, number, number] = [
            Number(lookVec.x.toFixed(3)),
            Number(lookVec.y.toFixed(3)),
            Number(lookVec.z.toFixed(3)),
          ];
          const yawDeg = ((s.tYaw * 180) / Math.PI).toFixed(1);
          const pitchDeg = ((s.tPitch * 180) / Math.PI).toFixed(1);
          const preset: EarthPreset = {
            view: "earth",
            zoom: Number(s.tZoom.toFixed(3)),
            yaw: Number(s.tYaw.toFixed(4)),
            pitch: Number(s.tPitch.toFixed(4)),
            earthRot: Number((s.earthRot % (Math.PI * 2)).toFixed(4)),
            orbitAngle: Number((s.orbitAngle % (Math.PI * 2)).toFixed(4)),
          };
          return {
            view: "earth",
            zoom: Number(s.zoom.toFixed(2)),
            position,
            direction,
            details: [
              { label: "Camera Pos", value: formatVec3(position, 2) },
              { label: "Look Dir", value: formatVec3(direction, 3) },
              { label: "Orbit Angles", value: `yaw ${yawDeg}°, pitch ${pitchDeg}°` },
              {
                label: "Earth / Moon",
                value: `${radToDeg(s.earthRot).toFixed(0)}° spin · ${radToDeg(s.orbitAngle).toFixed(0)}° orbit`,
              },
            ],
            preset,
          };
        },
        applyDefault: (preset: ViewPreset | null) => {
          if (preset && preset.view === "earth") {
            homeZoom = clamp(preset.zoom, MIN_ZOOM, MAX_ZOOM);
            homeYaw = preset.yaw;
            homePitch = clamp(preset.pitch, -1.25, 1.25);
            homeEarthRot = preset.earthRot;
            homeOrbitAngle = preset.orbitAngle;
          } else {
            homeZoom = DEFAULT_ZOOM;
            homeYaw = DEFAULT_YAW;
            homePitch = DEFAULT_PITCH;
            homeEarthRot = DEFAULT_EARTH_ROT;
            homeOrbitAngle = DEFAULT_ORBIT_ANGLE;
          }
        },
      };

      const loader = new THREE.TextureLoader();
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const sharpEarthCapable =
        supportsHighResTextures(4096, renderer.capabilities.maxTextureSize) &&
        window.matchMedia("(pointer: fine)").matches;
      const sharpMoonCapable = supportsDesktop8K(renderer.capabilities.maxTextureSize);

      (async () => {
        try {
          const [earthDay, earthNormal, earthRough, earthClouds, earthNight] = await Promise.all([
            loader.loadAsync(TEXTURES.earth.daySmall),
            loader.loadAsync(TEXTURES.earth.normal),
            loader.loadAsync(TEXTURES.earth.roughness),
            loader.loadAsync(TEXTURES.earth.clouds),
            loader.loadAsync(TEXTURES.earth.night),
          ]);
          if (cancelled) return;
          earthMat.map = prepareSphereTexture(THREE, earthDay, true, maxAniso, textures);
          earthMat.normalMap = prepareSphereTexture(THREE, earthNormal, false, maxAniso, textures);
          earthMat.normalScale.set(0.85, 0.85);
          earthMat.roughnessMap = prepareSphereTexture(
            THREE,
            earthRough,
            false,
            maxAniso,
            textures,
          );
          earthMat.color.set(0xffffff);
          earthMat.needsUpdate = true;

          cloudsMat.map = prepareSphereTexture(THREE, earthClouds, true, maxAniso, textures);
          cloudsMat.needsUpdate = true;

          nightMapUniform.value = prepareSphereTexture(THREE, earthNight, true, maxAniso, textures);
          hasNightMapUniform.value = 1;

          s.earthReady = true;

          if (!sharpEarthCapable) return;
          const sharpEarth = await loader.loadAsync(TEXTURES.earth.dayLarge);
          if (cancelled) return;
          earthMat.map = prepareSphereTexture(THREE, sharpEarth, true, maxAniso, textures);
          earthDay.dispose();
        } catch (error) {
          console.error(error);
          s.earthReady = true;
        }
      })();

      (async () => {
        try {
          const [mColor, mNormal] = await Promise.all([
            loader.loadAsync(TEXTURES.moon.colorSmall),
            loader.loadAsync(TEXTURES.moon.normal),
          ]);
          if (cancelled) return;
          moonMat.map = prepareSphereTexture(THREE, mColor, true, maxAniso, textures);
          moonMat.normalMap = prepareSphereTexture(THREE, mNormal, false, maxAniso, textures);
          moonMat.normalScale.set(1.15, 1.15);
          moonMat.color.set(0xffffff);
          moonMat.needsUpdate = true;
          s.moonReady = true;

          if (!sharpMoonCapable) return;
          const sharpMoon = await loader.loadAsync(TEXTURES.moon.colorLarge);
          if (cancelled) return;
          moonMat.map = prepareSphereTexture(THREE, sharpMoon, true, maxAniso, textures);
          mColor.dispose();
        } catch (error) {
          console.error(error);
          s.moonReady = true;
        }
      })();

      dispose = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        detachInput();
        engineRef.current = null;
        textures.forEach((t) => t.dispose());
        earthGeom.dispose();
        nightGeom.dispose();
        cloudsGeom.dispose();
        atmoGeom.dispose();
        limbGeom.dispose();
        orbitRingGeom.dispose();
        moonGeom.dispose();
        earthMat.dispose();
        nightMat.dispose();
        cloudsMat.dispose();
        atmoMat.dispose();
        limbMat.dispose();
        orbitRingMat.dispose();
        moonMat.dispose();
        haloMat.dispose();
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
      aria-label="Earth spinning at the center with the Moon orbiting around it in 3D perspective"
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
    />
  );
}
