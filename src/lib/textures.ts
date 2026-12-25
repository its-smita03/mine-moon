import type * as ThreeNamespace from "three";

type Three = typeof ThreeNamespace;

export const TEXTURES = {
  moon: {
    colorSmall: "/textures/moon-globe-color-4096.webp",
    colorLarge: "/textures/moon-globe-color-8192.webp",
    normal: "/textures/moon-globe-normal-4096.webp",
  },
  moonDisc: {
    small: "/textures/full-moon-disc-1536.webp",
    large: "/textures/full-moon-disc-3072.webp",
  },
  earth: {
    daySmall: "/textures/earth-day-2048.webp",
    dayLarge: "/textures/earth-day-4096.webp",
    normal: "/textures/earth-normal-2048.webp",
    roughness: "/textures/earth-roughness-2048.webp",
    clouds: "/textures/earth-clouds-1024.webp",
    night: "/textures/earth-night-2048.webp",
  },
  planets: {
    sun: "/textures/planets/sun-2048.webp",
    mercury: "/textures/planets/mercury-2048.webp",
    venus: "/textures/planets/venus-2048.webp",
    mars: "/textures/planets/mars-2048.webp",
    jupiter: "/textures/planets/jupiter-2048.webp",
    saturn: "/textures/planets/saturn-2048.webp",
    saturnRing: "/textures/planets/saturn-ring.webp",
    uranus: "/textures/planets/uranus-2048.webp",
    neptune: "/textures/planets/neptune-2048.webp",
  },
} as const;

export function supportsHighResTextures(minMaxTextureSize = 0, currentMaxTextureSize = 8192) {
  if (minMaxTextureSize > 0 && currentMaxTextureSize < minMaxTextureSize) {
    return false;
  }
  const hasLowMemory =
    "deviceMemory" in navigator &&
    typeof navigator.deviceMemory === "number" &&
    navigator.deviceMemory < 4;
  return !hasLowMemory;
}

export function supportsDesktop8K(currentMaxTextureSize: number) {
  return (
    supportsHighResTextures(8192, currentMaxTextureSize) &&
    window.matchMedia("(pointer: fine)").matches
  );
}

export function prepareSphereTexture(
  THREE: Three,
  texture: ThreeNamespace.Texture,
  isColor: boolean,
  anisotropy: number,
  registry: ThreeNamespace.Texture[],
) {
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  registry.push(texture);
  return texture;
}

export function createRadialHaloTexture(
  THREE: Three,
  size: number,
  innerRatio: number,
  stops: readonly [number, string][],
  registry: ThreeNamespace.Texture[],
) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, half * innerRatio, half, half, half);
    for (const [offset, color] of stops) {
      g.addColorStop(offset, color);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  registry.push(texture);
  return texture;
}
