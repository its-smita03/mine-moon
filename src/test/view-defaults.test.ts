import { beforeEach, describe, expect, it } from "vitest";

import { clearViewDefault, getSavedViewDefault, saveViewDefault } from "@/lib/view-defaults";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
}

describe("view-defaults storage", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      writable: true,
      value: createMemoryStorage(),
    });
  });

  it("saves, reads, and clears presets per view independently", () => {
    expect(getSavedViewDefault("3d")).toBeNull();
    expect(getSavedViewDefault("2d")).toBeNull();
    expect(getSavedViewDefault("earth")).toBeNull();

    saveViewDefault("earth", {
      view: "earth",
      zoom: 1.75,
      yaw: 0.42,
      pitch: -0.18,
      earthRot: 1.1,
      orbitAngle: 0.3,
    });
    saveViewDefault("3d", {
      view: "3d",
      zoom: 2.4,
      quaternion: [0, -0.7071, 0, 0.7071],
    });

    expect(getSavedViewDefault("earth")?.zoom).toBe(1.75);
    expect(getSavedViewDefault("3d")?.quaternion).toEqual([0, -0.7071, 0, 0.7071]);
    expect(getSavedViewDefault("2d")).toBeNull();

    clearViewDefault("earth");
    expect(getSavedViewDefault("earth")).toBeNull();
    expect(getSavedViewDefault("3d")?.zoom).toBe(2.4);
  });

  it("rejects malformed stored data safely", () => {
    window.localStorage.setItem(
      "my-moon-world:defaults:v1",
      JSON.stringify({ "3d": { view: "3d", zoom: "bad" } }),
    );
    expect(getSavedViewDefault("3d")).toBeNull();
  });
});
