import type * as ThreeNamespace from "three";

type Three = typeof ThreeNamespace;

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d")! };
}

export function createUranusRingTexture(THREE: Three, registry: ThreeNamespace.Texture[]) {
  const w = 512;
  const h = 32;
  const { canvas, ctx } = makeCanvas(w, h);
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, "rgba(170,225,240,0)");
  grad.addColorStop(0.25, "rgba(170,225,240,0.20)");
  grad.addColorStop(0.38, "rgba(190,235,250,0.06)");
  grad.addColorStop(0.55, "rgba(190,235,250,0.34)");
  grad.addColorStop(0.75, "rgba(170,225,240,0.16)");
  grad.addColorStop(0.88, "rgba(205,242,252,0.42)");
  grad.addColorStop(1.0, "rgba(170,225,240,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  registry.push(tex);
  return tex;
}

/** Photovoltaic solar-cell grid texture for the lunar orbiter solar wings. */
export function createSolarPanelTexture(THREE: Three, registry: ThreeNamespace.Texture[]) {
  const w = 512;
  const h = 128;
  const { canvas, ctx } = makeCanvas(w, h);

  ctx.fillStyle = "#0e2b63";
  ctx.fillRect(0, 0, w, h);

  // Individual silicon cells with subtle sheen
  const cols = 16;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#133a82" : "#103272";
      ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      // Fine silver fingers
      ctx.fillStyle = "rgba(190,218,255,0.25)";
      ctx.fillRect(c * cw + cw * 0.5, r * ch + 2, 1, ch - 4);
    }
  }
  ctx.strokeStyle = "#8ca8d9";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  registry.push(tex);
  return tex;
}

export function createStarDiscSpriteTexture(THREE: Three, registry: ThreeNamespace.Texture[]) {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.88)");
  g.addColorStop(0.55, "rgba(255,255,255,0.24)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  registry.push(tex);
  return tex;
}
