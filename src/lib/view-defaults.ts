import type { MoonView } from "@/lib/viewport-input";

export type Moon3DPreset = {
  view: "3d";
  zoom: number;
  quaternion: [number, number, number, number];
};

export type Moon2DPreset = {
  view: "2d";
  zoom: number;
  offsetRatio: [number, number];
};

export type EarthPreset = {
  view: "earth";
  zoom: number;
  yaw: number;
  pitch: number;
  earthRot: number;
  orbitAngle: number;
};

export type ViewPreset = Moon3DPreset | Moon2DPreset | EarthPreset;

export type SceneTelemetry = {
  view: MoonView;
  zoom: number;
  position: [number, number, number];
  direction: [number, number, number];
  details: { label: string; value: string }[];
  preset: ViewPreset;
};

const STORAGE_KEY = "my-moon-world:defaults:v1";

type StoredDefaults = Partial<Record<MoonView, ViewPreset>>;

function isFiniteTuple(value: unknown, length: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

function isValidPreset(view: MoonView, raw: unknown): raw is ViewPreset {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (obj["view"] !== view || typeof obj["zoom"] !== "number" || !Number.isFinite(obj["zoom"])) {
    return false;
  }
  if (view === "3d") return isFiniteTuple(obj["quaternion"], 4);
  if (view === "2d") return isFiniteTuple(obj["offsetRatio"], 2);
  return (
    typeof obj["yaw"] === "number" &&
    Number.isFinite(obj["yaw"]) &&
    typeof obj["pitch"] === "number" &&
    Number.isFinite(obj["pitch"]) &&
    typeof obj["earthRot"] === "number" &&
    Number.isFinite(obj["earthRot"]) &&
    typeof obj["orbitAngle"] === "number" &&
    Number.isFinite(obj["orbitAngle"])
  );
}

function readAll(): StoredDefaults {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? (parsed as StoredDefaults) : {};
  } catch {
    return {};
  }
}

export function getSavedViewDefault<V extends MoonView>(
  view: V,
): Extract<ViewPreset, { view: V }> | null {
  const candidate = readAll()[view];
  return isValidPreset(view, candidate) ? (candidate as Extract<ViewPreset, { view: V }>) : null;
}

export function saveViewDefault(view: MoonView, preset: ViewPreset): void {
  if (typeof window === "undefined") return;
  try {
    const next = { ...readAll(), [view]: preset };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function clearViewDefault(view: MoonView): void {
  if (typeof window === "undefined") return;
  try {
    const next = { ...readAll() };
    delete next[view];
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
}

export function formatVec3(v: readonly [number, number, number], digits = 2): string {
  return `(${v[0].toFixed(digits)}, ${v[1].toFixed(digits)}, ${v[2].toFixed(digits)})`;
}

export function radToDeg(rad: number): number {
  const deg = (rad * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
