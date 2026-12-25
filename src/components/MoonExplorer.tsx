import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

import {
  CosmicExplore3D,
  type ExploreController,
  type ExploreState,
} from "@/components/CosmicExplore3D";
import { EarthMoon3D } from "@/components/EarthMoon3D";
import { ExploreOverlay } from "@/components/ExploreOverlay";
import { FullMoon2D } from "@/components/FullMoon2D";
import { MoonGlobe3D } from "@/components/MoonGlobe3D";
import { Starfield } from "@/components/Starfield";
import { ViewInspector } from "@/components/ViewInspector";
import {
  clearViewDefault,
  getSavedViewDefault,
  saveViewDefault,
  type SceneTelemetry,
} from "@/lib/view-defaults";
import type { MoonEngine, MoonView } from "@/lib/viewport-input";

export type { MoonView } from "@/lib/viewport-input";

declare global {
  interface Window {
    __OBSERVATORY__?: {
      getSnapshot: () => SceneTelemetry | null;
    };
  }
}

const VIEWS: { id: MoonView; label: string }[] = [
  { id: "3d", label: "3D Moon" },
  { id: "2d", label: "2D Full Moon" },
  { id: "earth", label: "Earth" },
  { id: "explore", label: "Explore" },
];

const VIEW_HINTS: Record<MoonView, string> = {
  "3d": "Scroll or pinch to zoom · Drag to turn the Moon",
  "2d": "Scroll or pinch to zoom · Drag to look around",
  earth: "Scroll or pinch to zoom · Drag to orbit Earth & Moon",
  explore: "Auto or Manual · Tap any planet or star · Drag to orbit",
};

const EXPLORE_SPEEDS = [1, 1.5, 2] as const;

const INITIAL_EXPLORE_STATE: ExploreState = {
  stageIndex: 0,
  progress: 0,
  arrived: true,
  mode: "auto",
  playing: true,
  finished: false,
};

type Props = { view: MoonView; onViewChange: (view: MoonView) => void };

export function MoonExplorer({ view, onViewChange }: Props) {
  const engineRef = useRef<MoonEngine | null>(null);
  const exploreRef = useRef<ExploreController | null>(null);
  const [zoom, setZoom] = useState(1);
  const [moved, setMoved] = useState(false);
  const [ready, setReady] = useState(false);
  const [touched, setTouched] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [hasCustomDefault, setHasCustomDefault] = useState(false);
  const [exploreState, setExploreState] = useState<ExploreState>(INITIAL_EXPLORE_STATE);
  const [exploreSpeed, setExploreSpeed] = useState<number>(1);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [textVisible, setTextVisible] = useState(true);

  useEffect(() => {
    setHasCustomDefault(getSavedViewDefault(view) !== null);
  }, [view]);

  useEffect(() => {
    window.__OBSERVATORY__ = {
      getSnapshot: () => engineRef.current?.getSnapshot() ?? null,
    };
    return () => {
      delete window.__OBSERVATORY__;
    };
  }, []);

  useEffect(() => {
    if (view !== "explore") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        exploreRef.current?.togglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  const handleExploreState = useCallback((next: ExploreState) => {
    setExploreState(next);
  }, []);

  const cycleExploreSpeed = () => {
    const idx = EXPLORE_SPEEDS.indexOf(exploreSpeed as (typeof EXPLORE_SPEEDS)[number]);
    const next = EXPLORE_SPEEDS[(idx + 1) % EXPLORE_SPEEDS.length] ?? 1;
    setExploreSpeed(next);
    exploreRef.current?.setSpeed(next);
  };

  const switchView = (next: MoonView) => {
    if (next === view) return;
    setZoom(1);
    setMoved(false);
    setReady(false);
    setInspectorOpen(false);
    setExploreState(INITIAL_EXPLORE_STATE);
    setExploreSpeed(1);
    onViewChange(next);
  };

  const handleSetDefault = () => {
    const snapshot = engineRef.current?.getSnapshot();
    if (!snapshot) return;
    saveViewDefault(view, snapshot.preset);
    engineRef.current?.applyDefault(snapshot.preset);
    setHasCustomDefault(true);
    setMoved(false);
  };

  const handleRestoreDefault = () => {
    clearViewDefault(view);
    engineRef.current?.applyDefault(null);
    engineRef.current?.reset();
    setHasCustomDefault(false);
  };

  return (
    <main
      className="fixed inset-0 overflow-hidden select-none"
      style={{ background: "var(--gradient-sky)" }}
    >
      <Starfield />

      <div
        key={view}
        className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}
      >
        {view === "3d" && (
          <MoonGlobe3D
            engineRef={engineRef}
            onZoom={setZoom}
            onMoved={setMoved}
            onReady={setReady}
            onTouched={setTouched}
          />
        )}
        {view === "2d" && (
          <FullMoon2D
            engineRef={engineRef}
            onZoom={setZoom}
            onMoved={setMoved}
            onReady={setReady}
            onTouched={setTouched}
          />
        )}
        {view === "earth" && (
          <EarthMoon3D
            engineRef={engineRef}
            onZoom={setZoom}
            onMoved={setMoved}
            onReady={setReady}
            onTouched={setTouched}
          />
        )}
        {view === "explore" && (
          <CosmicExplore3D
            controllerRef={exploreRef}
            onStateChange={handleExploreState}
            onReady={setReady}
            onTouched={setTouched}
          />
        )}
      </div>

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

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2.5 px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-4">
        {view !== "explore" && inspectorOpen && (
          <ViewInspector
            view={view}
            engineRef={engineRef}
            hasCustomDefault={hasCustomDefault}
            onSetDefault={handleSetDefault}
            onRestoreDefault={handleRestoreDefault}
            onClose={() => setInspectorOpen(false)}
          />
        )}

        <p
          className={`text-center text-[0.65rem] font-light tracking-[0.2em] text-muted-foreground uppercase transition-opacity duration-700 ${touched || inspectorOpen ? "opacity-0" : "opacity-100"}`}
        >
          {VIEW_HINTS[view]}
        </p>

        {view === "explore" && (
          <ExploreOverlay
            state={exploreState}
            speed={exploreSpeed}
            voiceEnabled={voiceEnabled}
            textVisible={textVisible}
            controllerRef={exploreRef}
            onCycleSpeed={cycleExploreSpeed}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
            onToggleText={() => setTextVisible((v) => !v)}
          />
        )}

        <div
          role="group"
          aria-label="Observatory view"
          className="pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full border border-border bg-glass p-1 backdrop-blur-md sm:gap-1"
        >
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => switchView(v.id)}
              className={`rounded-full px-2.5 py-1.5 text-[0.66rem] tracking-[0.12em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden sm:px-4 sm:text-xs sm:tracking-[0.18em] ${
                view === v.id
                  ? "bg-primary text-primary-foreground shadow-moonlight"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {view !== "explore" && (
          <div className="pointer-events-auto flex items-center gap-3">
            <button
              type="button"
              aria-expanded={inspectorOpen}
              title="Inspect zoom, position & direction or set default"
              onClick={() => setInspectorOpen((open) => !open)}
              className={`flex min-w-28 items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs tracking-[0.18em] tabular-nums backdrop-blur-md transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden ${
                inspectorOpen
                  ? "border-primary/60 bg-accent text-foreground"
                  : "border-border bg-glass text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <SlidersHorizontal className="size-3" aria-hidden="true" />
              ZOOM {zoom.toFixed(1)}×
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.reset()}
              disabled={!moved}
              className="flex items-center gap-2 rounded-full border border-border bg-glass px-4 py-2 text-xs tracking-[0.18em] text-foreground uppercase backdrop-blur-md transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-45 disabled:hover:bg-glass"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {view === "earth" ? "Reset View" : "Reset Zoom"}
            </button>
          </div>
        )}

        <p className="text-[0.62rem] font-light tracking-[0.26em] text-muted-foreground/75 uppercase">
          Created by Smita Power
        </p>
      </div>
    </main>
  );
}
