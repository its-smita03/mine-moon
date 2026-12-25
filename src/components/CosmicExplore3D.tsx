import { useEffect, useRef, type RefObject } from "react";

import { EXPLORE_STAGES, TOTAL_EXPLORE_STAGES, type ExploreMode } from "@/lib/explore-stages";
import {
  createSolarPanelTexture,
  createStarDiscSpriteTexture,
  createUranusRingTexture,
} from "@/lib/planet-textures";
import {
  TEXTURES,
  createRadialHaloTexture,
  prepareSphereTexture,
  supportsDesktop8K,
} from "@/lib/textures";
import { attachViewportInput, clamp } from "@/lib/viewport-input";

export type ExploreController = {
  togglePlay: () => void;
  setMode: (mode: ExploreMode) => void;
  jumpToStage: (index: number) => void;
  nextStage: () => void;
  prevStage: () => void;
  setSpeed: (speed: number) => void;
  resetCameraOffset: () => void;
};

export type ExploreState = {
  stageIndex: number;
  progress: number;
  arrived: boolean;
  mode: ExploreMode;
  playing: boolean;
  finished: boolean;
};

type Props = {
  controllerRef: RefObject<ExploreController | null>;
  onStateChange: (state: ExploreState) => void;
  onReady: (ready: boolean) => void;
  onTouched: (touched: boolean) => void;
};

const INDIA_LON_RAD = (79 * Math.PI) / 180;
const INDIA_EARTH_ROT_Y = -Math.PI / 2 - INDIA_LON_RAD;
const INDIA_CAM_PITCH = (21 * Math.PI) / 180;
const EARTH_AXIAL_TILT = (23.44 * Math.PI) / 180;

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpAngle(a: number, b: number, t: number) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function seededRand(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Multi-scale cosmic tour engine supporting Auto (fly -> arrive -> speak -> next)
 * and Manual planet/moon/cosmos exploration via chapter selection or 3D tapping.
 */
export function CosmicExplore3D({ controllerRef, onStateChange, onReady, onTouched }: Props) {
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

      const canvas = renderer.domElement;
      canvas.className = "absolute inset-0 h-full w-full";
      mount.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 420);

      const geometries: import("three").BufferGeometry[] = [];
      const materials: import("three").Material[] = [];
      const textures: import("three").Texture[] = [];
      const clickableMeshes: import("three").Object3D[] = [];
      const trackGeom = <T extends import("three").BufferGeometry>(g: T) => {
        geometries.push(g);
        return g;
      };
      const trackMat = <T extends import("three").Material>(m: T) => {
        materials.push(m);
        return m;
      };
      const markClickable = <T extends import("three").Object3D>(obj: T, stageIndex: number) => {
        obj.userData["stageIndex"] = stageIndex;
        clickableMeshes.push(obj);
        return obj;
      };

      // --- Shared Lights -------------------------------------------------
      const sunDir = new THREE.Vector3(0.78, 0.34, 0.82).normalize();
      const keyLight = new THREE.DirectionalLight(0xfff5e6, 3.1);
      keyLight.position.copy(sunDir).multiplyScalar(25);
      scene.add(keyLight);
      scene.add(new THREE.AmbientLight(0x94b2ff, 0.56));

      const earthshineFill = new THREE.DirectionalLight(0x6d96ff, 0.36);
      earthshineFill.position.set(-0.6, -0.25, 1.0).normalize().multiplyScalar(14);
      scene.add(earthshineFill);

      const solarPointLight = new THREE.PointLight(0xfff2d6, 3.8, 70, 0.08);
      scene.add(solarPointLight);

      const starSprite = createStarDiscSpriteTexture(THREE, textures);
      const timeUniform = { value: 0 };

      // ===================================================================
      // LAYER A (Stages 0..3): India -> Earth -> Moon -> Lunar Satellite
      // ===================================================================
      const earthMoonLayer = new THREE.Group();
      scene.add(earthMoonLayer);

      const earthGroup = new THREE.Group();
      earthMoonLayer.add(earthGroup);

      const earthMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x16243d, roughness: 1, metalness: 0.08 }),
      );
      const earthMesh = markClickable(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1, 256, 128)), earthMat),
        1,
      );
      earthMesh.rotation.y = INDIA_EARTH_ROT_Y;
      earthGroup.add(earthMesh);

      const cloudsMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.86,
          roughness: 0.92,
          depthWrite: false,
        }),
      );
      const cloudsMesh = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(1.015, 128, 64)),
        cloudsMat,
      );
      cloudsMesh.rotation.y = INDIA_EARTH_ROT_Y;
      earthGroup.add(cloudsMesh);

      const nightUniform = { value: null as import("three").Texture | null };
      const hasNightUniform = { value: 0 };
      const nightMat = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          uniforms: {
            uNightMap: nightUniform,
            uSunDir: { value: sunDir.clone() },
            uHasMap: hasNightUniform,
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
              float mask = smoothstep(0.08, -0.22, sunDot);
              vec3 c = texture2D(uNightMap, vUv).rgb * mask * 1.15;
              gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
            }
          `,
        }),
      );
      const nightMesh = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(1.002, 128, 64)),
        nightMat,
      );
      nightMesh.rotation.y = INDIA_EARTH_ROT_Y;
      earthGroup.add(nightMesh);

      const earthAtmoMat = trackMat(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uSunDir: { value: sunDir.clone() } },
          vertexShader: `
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uSunDir;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              float h = clamp(dot(-normalize(vN), normalize(vV)) * 2.45, 0.0, 1.0);
              float rim = pow(h, 2.5);
              float day = smoothstep(-0.35, 0.45, dot(normalize(vN), normalize(uSunDir)));
              float i = rim * (0.2 + 0.95 * day);
              vec3 col = mix(vec3(0.20, 0.48, 0.96), vec3(0.45, 0.78, 1.0), day);
              gl_FragColor = vec4(col * i, i * 0.85);
            }
          `,
        }),
      );
      earthGroup.add(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.08, 96, 48)), earthAtmoMat),
      );

      const earthLimbMat = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uSunDir: { value: sunDir.clone() } },
          vertexShader: `
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uSunDir;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              float fresnel = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vV))), 4.2);
              float day = smoothstep(-0.25, 0.5, dot(normalize(vN), normalize(uSunDir)));
              float i = fresnel * (0.12 + 0.52 * day);
              vec3 sky = mix(vec3(0.22, 0.50, 0.98), vec3(0.52, 0.82, 1.0), day);
              gl_FragColor = vec4(sky * i, i);
            }
          `,
        }),
      );
      earthGroup.add(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.017, 96, 48)), earthLimbMat),
      );

      const moonOrbitGroup = new THREE.Group();
      moonOrbitGroup.rotation.order = "ZXY";
      moonOrbitGroup.rotation.x = 0.22;
      moonOrbitGroup.rotation.z = 0.16;
      earthMoonLayer.add(moonOrbitGroup);

      const MOON_ORBIT_R = 2.9;
      const MOON_R = 0.28;
      const ringSegs = 144;
      const ringPos = new Float32Array(ringSegs * 3);
      for (let i = 0; i < ringSegs; i++) {
        const a = (i / ringSegs) * Math.PI * 2;
        ringPos[i * 3] = Math.sin(a) * MOON_ORBIT_R;
        ringPos[i * 3 + 2] = Math.cos(a) * MOON_ORBIT_R;
      }
      const moonRingGeom = trackGeom(new THREE.BufferGeometry());
      moonRingGeom.setAttribute("position", new THREE.BufferAttribute(ringPos, 3));
      moonOrbitGroup.add(
        new THREE.LineLoop(
          moonRingGeom,
          trackMat(
            new THREE.LineBasicMaterial({ color: 0x9ab6ff, transparent: true, opacity: 0.18 }),
          ),
        ),
      );

      const moonPivot = new THREE.Group();
      moonOrbitGroup.add(moonPivot);

      const moonMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x26262b, roughness: 1, metalness: 0 }),
      );
      const moonMesh = markClickable(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(MOON_R, 256, 128)), moonMat),
        2,
      );
      moonMesh.rotation.y = -Math.PI / 2;
      moonPivot.add(moonMesh);

      const satOrbitPivot = new THREE.Group();
      satOrbitPivot.rotation.z = 0.35;
      moonPivot.add(satOrbitPivot);

      const satGroup = new THREE.Group();
      satGroup.position.set(MOON_R + 0.115, 0.04, 0);
      satOrbitPivot.add(satGroup);

      const goldFoilMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe6ad3e, metalness: 0.88, roughness: 0.24 }),
      );
      const silverMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xdce4f0, metalness: 0.85, roughness: 0.22 }),
      );
      const darkAlloyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x222938, metalness: 0.72, roughness: 0.35 }),
      );
      const solarWingTex = createSolarPanelTexture(THREE, textures);
      const solarMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: solarWingTex,
          emissive: 0x0a1c42,
          metalness: 0.45,
          roughness: 0.2,
        }),
      );

      satGroup.add(
        markClickable(
          new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.02, 0.02, 0.038, 8)), goldFoilMat),
          3,
        ),
      );
      const collarGeom = trackGeom(new THREE.CylinderGeometry(0.022, 0.022, 0.005, 16));
      const collarTop = new THREE.Mesh(collarGeom, silverMat);
      collarTop.position.y = 0.019;
      satGroup.add(collarTop);
      const collarBot = new THREE.Mesh(collarGeom, silverMat);
      collarBot.position.y = -0.019;
      satGroup.add(collarBot);

      const thruster = new THREE.Mesh(
        trackGeom(new THREE.ConeGeometry(0.009, 0.016, 16, 1, true)),
        darkAlloyMat,
      );
      thruster.position.y = -0.028;
      satGroup.add(thruster);

      const sensorPod = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(0.016, 0.014, 0.016)),
        darkAlloyMat,
      );
      sensorPod.position.set(-0.022, 0, 0);
      satGroup.add(sensorPod);

      const dishPoints = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.008, 0.002),
        new THREE.Vector2(0.016, 0.006),
        new THREE.Vector2(0.022, 0.012),
      ];
      const dishMesh = new THREE.Mesh(
        trackGeom(new THREE.LatheGeometry(dishPoints, 28)),
        silverMat,
      );
      dishMesh.position.set(0, 0.024, 0);
      satGroup.add(dishMesh);

      const feedHorn = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.0015, 0.002, 0.018, 8)),
        darkAlloyMat,
      );
      feedHorn.position.set(0, 0.032, 0);
      satGroup.add(feedHorn);

      const boom = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.002, 0.002, 0.19, 8)),
        silverMat,
      );
      boom.rotation.z = Math.PI / 2;
      satGroup.add(boom);

      const wingGeom = trackGeom(new THREE.BoxGeometry(0.072, 0.0025, 0.028));
      const wingL = markClickable(new THREE.Mesh(wingGeom, solarMat), 3);
      wingL.position.x = -0.064;
      wingL.rotation.x = 0.28;
      satGroup.add(wingL);

      const wingR = markClickable(new THREE.Mesh(wingGeom, solarMat), 3);
      wingR.position.x = 0.064;
      wingR.rotation.x = 0.28;
      satGroup.add(wingR);

      const scanBeam = new THREE.Mesh(
        trackGeom(new THREE.ConeGeometry(0.044, 0.105, 24, 1, true)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x5ce1ff,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      scanBeam.position.set(-0.068, 0, 0);
      scanBeam.rotation.z = -Math.PI / 2;
      satGroup.add(scanBeam);

      // ===================================================================
      // LAYER B (Stages 4..12): Solar System + Individual Planets & Moons
      // ===================================================================
      const solarLayer = new THREE.Group();
      scene.add(solarLayer);

      const sunMapUniform = { value: null as import("three").Texture | null };
      const hasSunMapUniform = { value: 0 };
      const sunMat = trackMat(
        new THREE.ShaderMaterial({
          uniforms: {
            uMap: sunMapUniform,
            uHasMap: hasSunMapUniform,
            uTime: timeUniform,
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            uniform float uHasMap;
            uniform float uTime;
            varying vec2 vUv;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
              vec2 uvA = vec2(vUv.x + uTime * 0.008, vUv.y);
              vec2 uvB = vec2(vUv.x - uTime * 0.005, vUv.y + sin(vUv.x * 18.0 + uTime) * 0.004);
              vec3 tex = uHasMap > 0.5
                ? (texture2D(uMap, uvA).rgb * 0.72 + texture2D(uMap, uvB).rgb * 0.38)
                : vec3(1.0, 0.65, 0.2);
              float limb = pow(max(0.0, dot(normalize(vN), normalize(vV))), 0.45);
              vec3 glow = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.94, 0.76), limb);
              gl_FragColor = vec4(tex * glow * 1.35, 1.0);
            }
          `,
        }),
      );
      const sunMesh = markClickable(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.92, 96, 48)), sunMat),
        5,
      );
      solarLayer.add(sunMesh);

      const sunHaloTex = createRadialHaloTexture(
        THREE,
        256,
        0.22,
        [
          [0, "rgba(255,244,200,0.95)"],
          [0.3, "rgba(255,176,64,0.45)"],
          [0.68, "rgba(255,100,20,0.12)"],
          [1, "rgba(255,80,10,0)"],
        ],
        textures,
      );
      const sunCorona = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: sunHaloTex,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      sunCorona.scale.setScalar(3.9);
      solarLayer.add(sunCorona);

      type PlanetNode = {
        name: string;
        stageIndex: number;
        pivot: import("three").Group;
        bodyHolder: import("three").Group;
        mesh: import("three").Mesh;
        mat: import("three").MeshStandardMaterial;
        texUrl: string;
        bumpScale: number;
        orbitSpeed: number;
        spinSpeed: number;
        closeDist: number;
        closePitch: number;
        moons: {
          pivot: import("three").Group;
          mat: import("three").MeshStandardMaterial;
          speed: number;
        }[];
      };

      const planetDefs: {
        name: string;
        stageIndex: number;
        orbit: number;
        r: number;
        speed: number;
        phase: number;
        tilt?: number;
        texUrl: string;
        bumpScale: number;
        closeDist: number;
        closePitch: number;
        atmoColor?: number;
        ring?: { inner: number; outer: number; url?: string; tex?: import("three").Texture };
        moons?: { dist: number; r: number; speed: number; col: number }[];
      }[] = [
        {
          name: "Mercury",
          stageIndex: 6,
          orbit: 1.6,
          r: 0.08,
          speed: 0.62,
          phase: 0.4,
          texUrl: TEXTURES.planets.mercury,
          bumpScale: 0.02,
          closeDist: 0.34,
          closePitch: 0.16,
        },
        {
          name: "Venus",
          stageIndex: 7,
          orbit: 2.1,
          r: 0.13,
          speed: 0.46,
          phase: 1.9,
          texUrl: TEXTURES.planets.venus,
          bumpScale: 0.008,
          closeDist: 0.54,
          closePitch: 0.16,
          atmoColor: 0xf4cf84,
        },
        {
          name: "Earth",
          stageIndex: 1,
          orbit: 2.7,
          r: 0.145,
          speed: 0.35,
          phase: 3.1,
          tilt: 0.41,
          texUrl: TEXTURES.earth.daySmall,
          bumpScale: 0.015,
          closeDist: 0.6,
          closePitch: 0.16,
          atmoColor: 0x5ca6ff,
          moons: [{ dist: 0.27, r: 0.038, speed: 1.8, col: 0xd9dde6 }],
        },
        {
          name: "Mars",
          stageIndex: 8,
          orbit: 3.3,
          r: 0.108,
          speed: 0.27,
          phase: 4.5,
          tilt: 0.44,
          texUrl: TEXTURES.planets.mars,
          bumpScale: 0.022,
          closeDist: 0.66,
          closePitch: 0.22,
          atmoColor: 0xe88b5a,
          moons: [
            { dist: 0.18, r: 0.018, speed: 2.3, col: 0xb2a69c },
            { dist: 0.23, r: 0.014, speed: 1.5, col: 0x998f88 },
          ],
        },
        {
          name: "Jupiter",
          stageIndex: 9,
          orbit: 4.45,
          r: 0.4,
          speed: 0.16,
          phase: 0.9,
          texUrl: TEXTURES.planets.jupiter,
          bumpScale: 0.008,
          closeDist: 2.15,
          closePitch: 0.24,
          atmoColor: 0xf0c999,
          moons: [
            { dist: 0.56, r: 0.032, speed: 2.4, col: 0xf2d96b },
            { dist: 0.67, r: 0.028, speed: 1.8, col: 0xdfd8cb },
            { dist: 0.78, r: 0.04, speed: 1.3, col: 0xb5ada0 },
            { dist: 0.91, r: 0.036, speed: 0.95, col: 0x918a82 },
          ],
        },
        {
          name: "Saturn",
          stageIndex: 10,
          orbit: 5.85,
          r: 0.33,
          speed: 0.11,
          phase: 2.5,
          tilt: 0.46,
          texUrl: TEXTURES.planets.saturn,
          bumpScale: 0.006,
          closeDist: 2.35,
          closePitch: 0.36,
          atmoColor: 0xf4dca8,
          ring: { inner: 0.44, outer: 0.84, url: TEXTURES.planets.saturnRing },
          moons: [
            { dist: 0.98, r: 0.044, speed: 1.1, col: 0xe8b96f },
            { dist: 0.89, r: 0.022, speed: 1.7, col: 0xf2f6fa },
          ],
        },
        {
          name: "Uranus",
          stageIndex: 11,
          orbit: 6.95,
          r: 0.21,
          speed: 0.08,
          phase: 5.2,
          tilt: 1.4,
          texUrl: TEXTURES.planets.uranus,
          bumpScale: 0.005,
          closeDist: 1.18,
          closePitch: 0.28,
          atmoColor: 0x96ebf5,
          ring: { inner: 0.28, outer: 0.38, tex: createUranusRingTexture(THREE, textures) },
          moons: [{ dist: 0.45, r: 0.024, speed: 1.4, col: 0xd0e0e6 }],
        },
        {
          name: "Neptune",
          stageIndex: 12,
          orbit: 7.85,
          r: 0.205,
          speed: 0.06,
          phase: 3.9,
          tilt: 0.49,
          texUrl: TEXTURES.planets.neptune,
          bumpScale: 0.006,
          closeDist: 1.05,
          closePitch: 0.22,
          atmoColor: 0x5c8fff,
          moons: [{ dist: 0.35, r: 0.028, speed: -1.3, col: 0xd9cdd6 }],
        },
      ];

      const planets: PlanetNode[] = [];
      const planetByStage = new Map<number, PlanetNode>();
      const moonGeomShared = trackGeom(new THREE.SphereGeometry(1, 32, 16));
      const orbitLineMat = trackMat(
        new THREE.LineBasicMaterial({ color: 0x7aa0e8, transparent: true, opacity: 0.16 }),
      );
      let saturnRingMat: import("three").MeshBasicMaterial | null = null;

      for (const def of planetDefs) {
        const oSegs = 128;
        const oPos = new Float32Array(oSegs * 3);
        for (let i = 0; i < oSegs; i++) {
          const a = (i / oSegs) * Math.PI * 2;
          oPos[i * 3] = Math.sin(a) * def.orbit;
          oPos[i * 3 + 2] = Math.cos(a) * def.orbit;
        }
        const oGeom = trackGeom(new THREE.BufferGeometry());
        oGeom.setAttribute("position", new THREE.BufferAttribute(oPos, 3));
        solarLayer.add(new THREE.LineLoop(oGeom, orbitLineMat));

        const pivot = new THREE.Group();
        pivot.rotation.y = def.phase;
        solarLayer.add(pivot);

        const bodyHolder = new THREE.Group();
        bodyHolder.position.set(def.orbit, 0, 0);
        if (def.tilt) bodyHolder.rotation.z = def.tilt;
        pivot.add(bodyHolder);

        const pMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.04 }),
        );
        const mesh = markClickable(
          new THREE.Mesh(trackGeom(new THREE.SphereGeometry(def.r, 96, 48)), pMat),
          def.stageIndex,
        );
        bodyHolder.add(mesh);

        if (def.atmoColor) {
          const rimCol = new THREE.Color(def.atmoColor);
          const pAtmoMat = trackMat(
            new THREE.ShaderMaterial({
              side: THREE.BackSide,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              uniforms: { uCol: { value: rimCol } },
              vertexShader: `
                varying vec3 vN;
                varying vec3 vV;
                void main() {
                  vec4 wp = modelMatrix * vec4(position, 1.0);
                  vN = normalize(mat3(modelMatrix) * normal);
                  vV = normalize(cameraPosition - wp.xyz);
                  gl_Position = projectionMatrix * viewMatrix * wp;
                }
              `,
              fragmentShader: `
                uniform vec3 uCol;
                varying vec3 vN;
                varying vec3 vV;
                void main() {
                  float f = pow(clamp(dot(-normalize(vN), normalize(vV)) * 2.4, 0.0, 1.0), 2.8);
                  gl_FragColor = vec4(uCol * f * 0.7, f * 0.65);
                }
              `,
            }),
          );
          bodyHolder.add(
            new THREE.Mesh(trackGeom(new THREE.SphereGeometry(def.r * 1.08, 48, 24)), pAtmoMat),
          );
        }

        if (def.ring) {
          const rGeom = trackGeom(new THREE.RingGeometry(def.ring.inner, def.ring.outer, 112));
          const uvAttr = rGeom.getAttribute("uv") as import("three").BufferAttribute;
          const posAttr = rGeom.getAttribute("position") as import("three").BufferAttribute;
          for (let i = 0; i < posAttr.count; i++) {
            const rx = posAttr.getX(i);
            const ry = posAttr.getY(i);
            const rad = Math.hypot(rx, ry);
            const u = (rad - def.ring.inner) / (def.ring.outer - def.ring.inner);
            uvAttr.setXY(i, u, 0.5);
          }
          const rMat = trackMat(
            new THREE.MeshBasicMaterial({
              map: def.ring.tex ?? null,
              transparent: true,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          if (def.name === "Saturn") saturnRingMat = rMat;
          const rMesh = markClickable(new THREE.Mesh(rGeom, rMat), def.stageIndex);
          rMesh.rotation.x = Math.PI / 2;
          bodyHolder.add(rMesh);
        }

        const moons: {
          pivot: import("three").Group;
          mat: import("three").MeshStandardMaterial;
          speed: number;
        }[] = [];
        for (const mDef of def.moons ?? []) {
          const mPivot = new THREE.Group();
          bodyHolder.add(mPivot);
          const mMat = trackMat(
            new THREE.MeshStandardMaterial({ color: mDef.col, roughness: 0.92 }),
          );
          const mMesh = markClickable(new THREE.Mesh(moonGeomShared, mMat), def.stageIndex);
          mMesh.scale.setScalar(mDef.r);
          mMesh.position.set(mDef.dist, 0, 0);
          mPivot.add(mMesh);
          moons.push({ pivot: mPivot, mat: mMat, speed: mDef.speed });
        }

        const node: PlanetNode = {
          name: def.name,
          stageIndex: def.stageIndex,
          pivot,
          bodyHolder,
          mesh,
          mat: pMat,
          texUrl: def.texUrl,
          bumpScale: def.bumpScale,
          orbitSpeed: def.speed,
          spinSpeed: 0.55,
          closeDist: def.closeDist,
          closePitch: def.closePitch,
          moons,
        };
        planets.push(node);
        if (def.stageIndex >= 6) planetByStage.set(def.stageIndex, node);
      }

      const beltRand = seededRand(314);
      const beltCount = 1500;
      const beltPos = new Float32Array(beltCount * 3);
      for (let i = 0; i < beltCount; i++) {
        const a = beltRand() * Math.PI * 2;
        const r = 3.65 + beltRand() * 0.48;
        beltPos[i * 3] = Math.cos(a) * r;
        beltPos[i * 3 + 1] = (beltRand() - 0.5) * 0.14;
        beltPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const beltGeom = trackGeom(new THREE.BufferGeometry());
      beltGeom.setAttribute("position", new THREE.BufferAttribute(beltPos, 3));
      const asteroidBelt = new THREE.Points(
        beltGeom,
        trackMat(
          new THREE.PointsMaterial({
            color: 0xa9a29a,
            size: 0.032,
            transparent: true,
            opacity: 0.72,
          }),
        ),
      );
      solarLayer.add(asteroidBelt);

      // ===================================================================
      // LAYER C (Stage 13): Relativistic Black Hole
      // ===================================================================
      const blackHoleLayer = new THREE.Group();
      scene.add(blackHoleLayer);

      blackHoleLayer.add(
        new THREE.Mesh(
          trackGeom(new THREE.SphereGeometry(1.04, 64, 32)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0x000000 })),
        ),
      );

      const accretionMat = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: timeUniform },
          vertexShader: `
            varying vec3 vPos;
            void main() {
              vPos = position;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            varying vec3 vPos;
            void main() {
              float r = length(vPos.xy);
              float norm = clamp((r - 1.14) / 3.2, 0.0, 1.0);
              float angle = atan(vPos.y, vPos.x);
              float f1 = sin(angle * 3.0 + r * 8.0 - uTime * 2.2) * 0.5 + 0.5;
              float f2 = sin(angle * 7.0 - r * 14.0 - uTime * 3.6) * 0.5 + 0.5;
              float f3 = sin(angle * 13.0 + r * 22.0 - uTime * 4.8) * 0.5 + 0.5;
              float filaments = 0.35 + 0.65 * (f1 * 0.45 + f2 * 0.35 + f3 * 0.2);
              float radial = smoothstep(0.0, 0.1, norm) * pow(1.0 - norm, 1.6);
              float isco = exp(-pow((r - 1.24) * 11.0, 2.0)) * 1.5;
              float doppler = 0.62 + 0.52 * cos(angle + 0.5);
              float alpha = clamp((radial * filaments + isco) * doppler, 0.0, 1.0);
              vec3 hot = vec3(1.0, 0.95, 0.82);
              vec3 mid = vec3(1.0, 0.55, 0.15);
              vec3 cool = vec3(0.58, 0.14, 0.06);
              vec3 col = mix(hot, mid, smoothstep(0.04, 0.38, norm));
              col = mix(col, cool, smoothstep(0.38, 0.95, norm));
              col = mix(col, vec3(0.85, 0.92, 1.0), clamp((doppler - 0.95) * 1.4, 0.0, 0.35));
              gl_FragColor = vec4(col * (1.25 + isco), alpha);
            }
          `,
        }),
      );
      const diskMesh = new THREE.Mesh(
        trackGeom(new THREE.RingGeometry(1.12, 4.35, 160, 12)),
        accretionMat,
      );
      diskMesh.rotation.x = Math.PI / 2 - 0.17;
      blackHoleLayer.add(diskMesh);

      const lensShellMat = trackMat(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: timeUniform },
          vertexShader: `
            varying vec3 vN;
            varying vec3 vV;
            varying vec3 vLocal;
            void main() {
              vLocal = position;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform float uTime;
            varying vec3 vN;
            varying vec3 vV;
            varying vec3 vLocal;
            void main() {
              float edge = clamp(dot(-normalize(vN), normalize(vV)), 0.0, 1.0);
              float photon = exp(-pow((edge - 0.62) * 8.5, 2.0));
              float outerBend = pow(edge, 3.0) * 0.45;
              float swirl = 0.78 + 0.22 * sin(atan(vLocal.y, vLocal.x) * 6.0 - uTime * 2.8);
              vec3 col = mix(vec3(1.0, 0.56, 0.16), vec3(1.0, 0.94, 0.8), photon);
              float alpha = clamp((photon + outerBend) * swirl, 0.0, 0.95);
              gl_FragColor = vec4(col * alpha * 1.25, alpha);
            }
          `,
        }),
      );
      blackHoleLayer.add(
        new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.42, 96, 48)), lensShellMat),
      );

      const jetMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x70b8ff,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      const jetGeom = trackGeom(new THREE.ConeGeometry(0.42, 3.8, 32, 1, true));
      const jetTop = new THREE.Mesh(jetGeom, jetMat);
      jetTop.position.y = 2.6;
      jetTop.rotation.x = Math.PI;
      blackHoleLayer.add(jetTop);
      const jetBot = new THREE.Mesh(jetGeom, jetMat);
      jetBot.position.y = -2.6;
      blackHoleLayer.add(jetBot);

      // ===================================================================
      // LAYER D (Stage 14): Observable Universe Cosmic Web
      // ===================================================================
      const cosmicWebLayer = new THREE.Group();
      scene.add(cosmicWebLayer);

      const webRand = seededRand(777);
      const nodeCount = 64;
      const webNodes: import("three").Vector3[] = [];
      for (let i = 0; i < nodeCount; i++) {
        const u = webRand() * 2 - 1;
        const theta = webRand() * Math.PI * 2;
        const rad = 0.9 + Math.pow(webRand(), 0.72) * 4.5;
        const sxy = Math.sqrt(1 - u * u);
        webNodes.push(
          new THREE.Vector3(rad * sxy * Math.cos(theta), rad * u, rad * sxy * Math.sin(theta)),
        );
      }

      const webLines: number[] = [];
      const webSparkPos: number[] = [];
      const webSparkCol: number[] = [];
      const cA = new THREE.Color(0x88b8ff);
      const cB = new THREE.Color(0xd18eff);
      const cCore = new THREE.Color(0xffdfa8);
      const cTmp = new THREE.Color();
      const midPt = new THREE.Vector3();
      const pTmp = new THREE.Vector3();

      for (let i = 0; i < nodeCount; i++) {
        const nPos = webNodes[i]!;
        if (i < 24) {
          const cluster = new THREE.Sprite(
            trackMat(
              new THREE.SpriteMaterial({
                map: starSprite,
                color: i % 2 === 0 ? 0xc2b8ff : 0x9ec6ff,
                transparent: true,
                opacity: 0.48,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            ),
          );
          cluster.position.copy(nPos);
          cluster.scale.setScalar(0.65 + webRand() * 0.45);
          cosmicWebLayer.add(cluster);
        }

        for (let j = i + 1; j < nodeCount; j++) {
          const a = nPos;
          const b = webNodes[j]!;
          const d = a.distanceTo(b);
          if (d < 2.75) {
            midPt
              .copy(a)
              .add(b)
              .multiplyScalar(0.5)
              .add(
                new THREE.Vector3(
                  (webRand() - 0.5) * 0.55,
                  (webRand() - 0.5) * 0.55,
                  (webRand() - 0.5) * 0.55,
                ),
              );
            const segs = 6;
            for (let sIdx = 0; sIdx < segs; sIdx++) {
              const t0 = sIdx / segs;
              const t1 = (sIdx + 1) / segs;
              webLines.push(
                (1 - t0) * (1 - t0) * a.x + 2 * (1 - t0) * t0 * midPt.x + t0 * t0 * b.x,
                (1 - t0) * (1 - t0) * a.y + 2 * (1 - t0) * t0 * midPt.y + t0 * t0 * b.y,
                (1 - t0) * (1 - t0) * a.z + 2 * (1 - t0) * t0 * midPt.z + t0 * t0 * b.z,
                (1 - t1) * (1 - t1) * a.x + 2 * (1 - t1) * t1 * midPt.x + t1 * t1 * b.x,
                (1 - t1) * (1 - t1) * a.y + 2 * (1 - t1) * t1 * midPt.y + t1 * t1 * b.y,
                (1 - t1) * (1 - t1) * a.z + 2 * (1 - t1) * t1 * midPt.z + t1 * t1 * b.z,
              );
            }

            const sparks = 42;
            for (let k = 0; k < sparks; k++) {
              const t = webRand();
              pTmp.set(
                (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * midPt.x + t * t * b.x,
                (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * midPt.y + t * t * b.y,
                (1 - t) * (1 - t) * a.z + 2 * (1 - t) * t * midPt.z + t * t * b.z,
              );
              const jitter = 0.22;
              webSparkPos.push(
                pTmp.x + (webRand() - 0.5) * jitter,
                pTmp.y + (webRand() - 0.5) * jitter,
                pTmp.z + (webRand() - 0.5) * jitter,
              );
              cTmp.copy(cA).lerp(cB, webRand());
              if (t < 0.14 || t > 0.86) cTmp.lerp(cCore, 0.45);
              webSparkCol.push(cTmp.r, cTmp.g, cTmp.b);
            }
          }
        }
      }

      const webLineGeom = trackGeom(new THREE.BufferGeometry());
      webLineGeom.setAttribute("position", new THREE.Float32BufferAttribute(webLines, 3));
      cosmicWebLayer.add(
        new THREE.LineSegments(
          webLineGeom,
          trackMat(
            new THREE.LineBasicMaterial({
              color: 0x9aa8ff,
              transparent: true,
              opacity: 0.22,
              blending: THREE.AdditiveBlending,
            }),
          ),
        ),
      );

      const webPtsGeom = trackGeom(new THREE.BufferGeometry());
      webPtsGeom.setAttribute("position", new THREE.Float32BufferAttribute(webSparkPos, 3));
      webPtsGeom.setAttribute("color", new THREE.Float32BufferAttribute(webSparkCol, 3));
      cosmicWebLayer.add(
        new THREE.Points(
          webPtsGeom,
          trackMat(
            new THREE.PointsMaterial({
              size: 0.15,
              map: starSprite,
              vertexColors: true,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          ),
        ),
      );

      // ===================================================================
      // Animation, Arrive-Then-Speak Target State & Per-Body Camera Pose
      // ===================================================================
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const maxIdx = TOTAL_EXPLORE_STAGES - 1;

      const s = {
        w: 1,
        h: 1,
        aspect: 1,
        progress: 0,
        targetIndex: 0,
        arrived: true,
        mode: (reduceMotion ? "manual" : "auto") as ExploreMode,
        playing: !reduceMotion,
        speed: 1,
        yawOffset: 0,
        tYawOffset: 0,
        pitchOffset: 0,
        tPitchOffset: 0,
        zoomFactor: 1,
        tZoomFactor: 1,
        timeSec: 0,
        lastMs: 0,
        earthReady: false,
        moonReady: false,
        drawn: false,
        lastReportedStage: -1,
        lastReportedArrived: false,
        lastReportedPlaying: !reduceMotion,
        lastReportedMode: (reduceMotion ? "manual" : "auto") as ExploreMode,
        lastReportedProgress: -1,
      };

      const resize = () => {
        const rect = stage.getBoundingClientRect();
        s.w = Math.max(1, rect.width);
        s.h = Math.max(1, rect.height);
        s.aspect = s.w / s.h;
        const coarse = window.matchMedia("(pointer: coarse)").matches;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
        renderer.setSize(s.w, s.h, false);
        camera.fov = s.aspect < 1 ? clamp(44 / Math.pow(s.aspect, 0.34), 44, 58) : 44;
        camera.aspect = s.aspect;
        camera.updateProjectionMatrix();
      };

      const origin = new THREE.Vector3(0, 0, 0);
      const focusTarget = new THREE.Vector3();
      const tmpTargetA = new THREE.Vector3();
      const tmpTargetB = new THREE.Vector3();
      const camPos = new THREE.Vector3();

      type CameraPose = {
        target: import("three").Vector3;
        dist: number;
        pitch: number;
        yaw: number;
      };

      const readStagePose = (idx: number, outTarget: import("three").Vector3): CameraPose => {
        if (idx <= 0) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 1.58, pitch: INDIA_CAM_PITCH, yaw: 0 };
        }
        if (idx === 1) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 3.2, pitch: 0.14, yaw: 0 };
        }
        if (idx === 2) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 6.2, pitch: 0.18, yaw: 0 };
        }
        if (idx === 3) {
          moonPivot.getWorldPosition(outTarget);
          return { target: outTarget, dist: 0.92, pitch: 0.14, yaw: 0 };
        }
        if (idx === 4) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 11.4, pitch: 0.46, yaw: 0 };
        }
        if (idx === 5) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 3.3, pitch: 0.18, yaw: 0.2 };
        }
        if (idx >= 6 && idx <= 12) {
          const pl = planetByStage.get(idx);
          if (pl) {
            pl.bodyHolder.getWorldPosition(outTarget);
            const sunFacingYaw = Math.atan2(-outTarget.x, -outTarget.z) + 0.62;
            return {
              target: outTarget,
              dist: pl.closeDist,
              pitch: pl.closePitch,
              yaw: sunFacingYaw,
            };
          }
        }
        if (idx === 13) {
          outTarget.copy(origin);
          return { target: outTarget, dist: 6.4, pitch: 0.22, yaw: 0.45 };
        }
        outTarget.copy(origin);
        return { target: outTarget, dist: 10.6, pitch: 0.28, yaw: 0.15 };
      };

      const applyLayer = (group: import("three").Group, scale: number, visible: boolean) => {
        group.visible = visible && scale > 0.002;
        if (group.visible) group.scale.setScalar(scale);
      };

      let raf = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dtMs = Math.min(64, now - (s.lastMs || now));
        const dt = dtMs / 1000;
        s.lastMs = now;
        s.timeSec += dt;
        timeUniform.value = s.timeSec;

        // Fly smoothly to targetIndex, then mark arrived=true once settled
        const diff = s.targetIndex - s.progress;
        if (Math.abs(diff) < 0.008) {
          s.progress = s.targetIndex;
          s.arrived = true;
        } else {
          s.arrived = false;
          const speedScale = s.mode === "auto" ? s.speed : 1.25;
          const step =
            Math.sign(diff) *
            Math.min(
              Math.abs(diff),
              dt * 0.55 * speedScale + Math.abs(diff) * (1 - Math.exp(-dt * 2.5 * speedScale)),
            );
          s.progress += step;
        }

        const p = s.progress;
        const portraitBoost = s.aspect < 1 ? 1.24 : 1;

        const earthSpinT = smoothstep(0.35, 1.3, p);
        const earthSpinAngle = INDIA_EARTH_ROT_Y + earthSpinT * (s.timeSec * 0.14);
        earthMesh.rotation.y = earthSpinAngle;
        nightMesh.rotation.y = earthSpinAngle;
        cloudsMesh.rotation.y = earthSpinAngle + earthSpinT * (s.timeSec * 0.025);
        earthGroup.rotation.z = EARTH_AXIAL_TILT * smoothstep(0.3, 1.1, p);

        const moonAngle = 0.45 + s.timeSec * 0.28;
        moonPivot.position.set(
          Math.sin(moonAngle) * MOON_ORBIT_R,
          0,
          Math.cos(moonAngle) * MOON_ORBIT_R,
        );
        moonPivot.lookAt(0, 0, 0);
        satOrbitPivot.rotation.y = s.timeSec * 0.9;

        const inPlanetVisit = p > 5.2 && p < 12.6;
        const orbitTimeScale = inPlanetVisit ? 0.08 : 0.45;
        sunMesh.rotation.y = s.timeSec * 0.1;
        asteroidBelt.rotation.y = s.timeSec * 0.03;
        for (const pl of planets) {
          pl.pivot.rotation.y += pl.orbitSpeed * dt * orbitTimeScale;
          pl.mesh.rotation.y += pl.spinSpeed * dt;
          for (const mn of pl.moons) {
            mn.pivot.rotation.y += mn.speed * dt;
          }
        }
        cosmicWebLayer.rotation.y = s.timeSec * 0.02;

        // --- Multi-scale Layer Visibility & Scaling ----------------------
        const earthScale =
          p <= 3.15 ? 1 : p <= 4.15 ? Math.pow(0.05, smoothstep(3.15, 4.15, p)) : 0.0001;
        applyLayer(earthMoonLayer, earthScale, p < 4.2);

        const solarScale =
          p < 3.2
            ? 0.0001
            : p <= 4.0
              ? lerp(2.8, 1.0, smoothstep(3.2, 4.0, p))
              : p <= 12.2
                ? 1.0
                : Math.pow(0.035, smoothstep(12.2, 13.15, p));
        applyLayer(solarLayer, solarScale, p >= 3.2 && p < 13.2);
        solarPointLight.intensity = p >= 3.2 && p < 13.2 ? 3.8 : 0;

        const bhScale =
          p < 12.2
            ? 0.0001
            : p <= 13.0
              ? lerp(0.18, 1.0, smoothstep(12.2, 13.0, p))
              : Math.pow(0.05, smoothstep(13.2, 14.15, p));
        applyLayer(blackHoleLayer, bhScale, p >= 12.2 && p < 14.2);

        const webScale = p < 13.2 ? 0.0001 : lerp(2.4, 1.0, smoothstep(13.2, 14.0, p));
        applyLayer(cosmicWebLayer, webScale, p >= 13.2);

        scene.updateMatrixWorld(true);

        const idxA = Math.min(maxIdx, Math.floor(p));
        const idxB = Math.min(maxIdx, idxA + 1);
        const segT = smoothstep(0, 1, p - idxA);

        const poseA = readStagePose(idxA, tmpTargetA);
        const poseB = readStagePose(idxB, tmpTargetB);

        focusTarget.copy(poseA.target).lerp(poseB.target, segT);
        const baseDist = lerp(poseA.dist, poseB.dist, segT) * portraitBoost;
        const basePitch = lerp(poseA.pitch, poseB.pitch, segT);
        const baseYaw = lerpAngle(poseA.yaw, poseB.yaw, segT);

        const f = 1 - Math.exp(-dtMs / 80);
        s.yawOffset += (s.tYawOffset - s.yawOffset) * f;
        s.pitchOffset += (s.tPitchOffset - s.pitchOffset) * f;
        s.zoomFactor += (s.tZoomFactor - s.zoomFactor) * f;

        const gentleSway =
          s.mode === "auto" && s.playing && s.arrived ? Math.sin(s.timeSec * 0.22) * 0.09 : 0;
        const yaw = baseYaw + s.yawOffset + gentleSway;
        const pitch = clamp(basePitch + s.pitchOffset, -1.25, 1.25);
        const dist = clamp(baseDist / s.zoomFactor, 0.16, 28);

        const cosP = Math.cos(pitch);
        camPos.set(
          focusTarget.x + dist * Math.sin(yaw) * cosP,
          focusTarget.y + dist * Math.sin(pitch),
          focusTarget.z + dist * Math.cos(yaw) * cosP,
        );
        camera.position.copy(camPos);
        camera.lookAt(focusTarget);

        renderer.render(scene, camera);

        if (s.earthReady && s.moonReady && !s.drawn) {
          s.drawn = true;
          mount.setAttribute("data-scene-ready", "true");
          onReady(true);
        }

        const stageIndex = s.arrived ? s.targetIndex : Math.min(maxIdx, Math.round(p));
        const finished = s.mode === "auto" && !s.playing && s.arrived && s.targetIndex >= maxIdx;
        if (
          stageIndex !== s.lastReportedStage ||
          s.arrived !== s.lastReportedArrived ||
          s.playing !== s.lastReportedPlaying ||
          s.mode !== s.lastReportedMode ||
          Math.abs(p - s.lastReportedProgress) > 0.02
        ) {
          s.lastReportedStage = stageIndex;
          s.lastReportedArrived = s.arrived;
          s.lastReportedPlaying = s.playing;
          s.lastReportedMode = s.mode;
          s.lastReportedProgress = p;
          onStateChange({
            stageIndex,
            progress: p,
            arrived: s.arrived,
            mode: s.mode,
            playing: s.playing,
            finished,
          });
        }
      };

      // --- Tap/Click Raycasting on 3D Planets, Moons, Sun & Satellite ----
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      let downPos: { x: number; y: number } | null = null;

      const isVisibleInTree = (obj: import("three").Object3D) => {
        let cur: import("three").Object3D | null = obj;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      };

      const onTapPointerDown = (e: PointerEvent) => {
        if (e.isPrimary) downPos = { x: e.clientX, y: e.clientY };
      };

      const onTapPointerUp = (e: PointerEvent) => {
        if (!e.isPrimary || !downPos) return;
        const movedPx = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        downPos = null;
        if (movedPx > 6) return;

        const rect = stage.getBoundingClientRect();
        ndc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const visibleTargets = clickableMeshes.filter(isVisibleInTree);
        const hits = raycaster.intersectObjects(visibleTargets, false);
        const hit = hits[0];
        if (!hit) return;
        const pickedStage = hit.object.userData["stageIndex"];
        if (typeof pickedStage === "number") {
          s.targetIndex = clamp(pickedStage, 0, maxIdx);
          s.arrived = false;
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        }
      };

      mount.addEventListener("pointerdown", onTapPointerDown);
      mount.addEventListener("pointerup", onTapPointerUp);

      const detachInput = attachViewportInput({
        stage,
        mount,
        onInteract: () => onTouched(true),
        onDrag: (dx, dy) => {
          const scale = 2.6 / Math.min(s.w, s.h);
          s.tYawOffset -= dx * scale;
          s.tPitchOffset = clamp(s.tPitchOffset + dy * scale, -0.9, 0.9);
        },
        onWheelZoom: (_p, factor) => {
          s.tZoomFactor = clamp(s.tZoomFactor * factor, 0.65, 2.5);
        },
        onPinch: (_mid, scale, panDx, panDy) => {
          s.tZoomFactor = clamp(s.tZoomFactor * scale, 0.65, 2.5);
          const dragScale = 2.6 / Math.min(s.w, s.h);
          s.tYawOffset -= panDx * dragScale;
          s.tPitchOffset = clamp(s.tPitchOffset + panDy * dragScale, -0.9, 0.9);
        },
        onDoubleClick: () => {
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        },
      });

      const observer = new ResizeObserver(resize);
      observer.observe(stage);

      resize();
      raf = requestAnimationFrame(frame);

      controllerRef.current = {
        togglePlay: () => {
          s.mode = "auto";
          if (!s.playing && s.targetIndex >= maxIdx && s.arrived) {
            s.progress = 0;
            s.targetIndex = 0;
            s.arrived = true;
          }
          s.playing = !s.playing;
        },
        setMode: (mode) => {
          s.mode = mode;
          if (mode === "manual") {
            s.playing = false;
            s.targetIndex = clamp(Math.round(s.progress), 0, maxIdx);
          } else {
            if (s.targetIndex >= maxIdx && s.arrived) {
              s.progress = 0;
              s.targetIndex = 0;
              s.arrived = true;
            }
            s.playing = true;
          }
        },
        jumpToStage: (index) => {
          s.targetIndex = clamp(index, 0, maxIdx);
          s.arrived = Math.abs(s.targetIndex - s.progress) < 0.008;
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        },
        nextStage: () => {
          if (s.targetIndex >= maxIdx) {
            s.playing = false;
            return;
          }
          s.targetIndex = Math.min(maxIdx, s.targetIndex + 1);
          s.arrived = false;
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        },
        prevStage: () => {
          s.targetIndex = Math.max(0, s.targetIndex - 1);
          s.arrived = false;
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        },
        setSpeed: (speed) => {
          s.speed = speed;
        },
        resetCameraOffset: () => {
          s.tZoomFactor = 1;
          s.tYawOffset = 0;
          s.tPitchOffset = 0;
        },
      };

      const loader = new THREE.TextureLoader();
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const sharpMoonCapable = supportsDesktop8K(renderer.capabilities.maxTextureSize);

      (async () => {
        try {
          const [earthDay, earthNormal, earthRough, earthClouds, earthNight] = await Promise.all([
            loader.loadAsync(TEXTURES.earth.dayLarge),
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
          nightUniform.value = prepareSphereTexture(THREE, earthNight, true, maxAniso, textures);
          hasNightUniform.value = 1;
          s.earthReady = true;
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
          const preparedColor = prepareSphereTexture(THREE, mColor, true, maxAniso, textures);
          moonMat.map = preparedColor;
          moonMat.normalMap = prepareSphereTexture(THREE, mNormal, false, maxAniso, textures);
          moonMat.normalScale.set(1.15, 1.15);
          moonMat.color.set(0xffffff);
          moonMat.needsUpdate = true;

          for (const pl of planets) {
            for (const mn of pl.moons) {
              mn.mat.map = preparedColor;
              mn.mat.bumpMap = preparedColor;
              mn.mat.bumpScale = 0.008;
              mn.mat.needsUpdate = true;
            }
          }
          s.moonReady = true;

          if (!sharpMoonCapable) return;
          const sharpMoon = await loader.loadAsync(TEXTURES.moon.colorLarge);
          if (cancelled) return;
          moonMat.map = prepareSphereTexture(THREE, sharpMoon, true, maxAniso, textures);
        } catch (error) {
          console.error(error);
          s.moonReady = true;
        }
      })();

      (async () => {
        try {
          const [sunTex, ringTex, ...planetTexList] = await Promise.all([
            loader.loadAsync(TEXTURES.planets.sun),
            loader.loadAsync(TEXTURES.planets.saturnRing),
            ...planets.map((pl) => loader.loadAsync(pl.texUrl)),
          ]);
          if (cancelled) return;

          sunMapUniform.value = prepareSphereTexture(THREE, sunTex, true, maxAniso, textures);
          hasSunMapUniform.value = 1;

          if (saturnRingMat) {
            ringTex.colorSpace = THREE.SRGBColorSpace;
            ringTex.anisotropy = maxAniso;
            textures.push(ringTex);
            saturnRingMat.map = ringTex;
            saturnRingMat.needsUpdate = true;
          }

          planets.forEach((pl, i) => {
            const pTex = planetTexList[i];
            if (!pTex) return;
            const prepared = prepareSphereTexture(THREE, pTex, true, maxAniso, textures);
            pl.mat.map = prepared;
            pl.mat.bumpMap = prepared;
            pl.mat.bumpScale = pl.bumpScale;
            pl.mat.needsUpdate = true;
          });
        } catch (error) {
          console.error(error);
        }
      })();

      dispose = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        mount.removeEventListener("pointerdown", onTapPointerDown);
        mount.removeEventListener("pointerup", onTapPointerUp);
        detachInput();
        controllerRef.current = null;
        textures.forEach((t) => t.dispose());
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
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
  }, [controllerRef, onStateChange, onReady, onTouched]);

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="Interactive cosmic tour from India through the Solar System planets, moons, black hole, and cosmic web"
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
    />
  );
}
