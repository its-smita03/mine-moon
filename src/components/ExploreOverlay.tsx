import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";

import type { ExploreController, ExploreState } from "@/components/CosmicExplore3D";
import { EXPLORE_STAGES, type ExploreMode } from "@/lib/explore-stages";
import {
  isSpeechSupported,
  speakStageNarration,
  stopNarration,
  warmUpVoices,
} from "@/lib/speech-narrator";

type Props = {
  state: ExploreState;
  speed: number;
  voiceEnabled: boolean;
  textVisible: boolean;
  controllerRef: React.RefObject<ExploreController | null>;
  onCycleSpeed: () => void;
  onToggleVoice: () => void;
  onToggleText: () => void;
};

export function ExploreOverlay({
  state,
  speed,
  voiceEnabled,
  textVisible,
  controllerRef,
  onCycleSpeed,
  onToggleVoice,
  onToggleText,
}: Props) {
  const stage = EXPLORE_STAGES[state.stageIndex] ?? EXPLORE_STAGES[0]!;
  const maxIndex = EXPLORE_STAGES.length - 1;
  const progressPct = Math.round((state.progress / maxIndex) * 100);
  const activePillRef = useRef<HTMLButtonElement | null>(null);
  const cancelSpeechRef = useRef<(() => void) | null>(null);
  const [speechAvailable, setSpeechAvailable] = useState(false);

  useEffect(() => {
    setSpeechAvailable(isSpeechSupported());
    const stopWarmup = warmUpVoices();
    return () => {
      stopWarmup();
      cancelSpeechRef.current?.();
      stopNarration();
    };
  }, []);

  useEffect(() => {
    activePillRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [state.stageIndex]);

  // Arrive -> Speak -> Advance choreography:
  // Wait until camera arrives at the target body before starting speech or dwell timer.
  useEffect(() => {
    cancelSpeechRef.current?.();
    cancelSpeechRef.current = null;

    if (!state.arrived) {
      stopNarration();
      return;
    }

    const canAutoAdvance = state.mode === "auto" && state.playing && state.stageIndex < maxIndex;

    if (voiceEnabled) {
      cancelSpeechRef.current = speakStageNarration(stage, {
        speed,
        onComplete: () => {
          if (canAutoAdvance) {
            controllerRef.current?.nextStage();
          }
        },
      });
      return () => {
        cancelSpeechRef.current?.();
        cancelSpeechRef.current = null;
      };
    }

    if (!canAutoAdvance) return;

    const timerId = window.setTimeout(
      () => controllerRef.current?.nextStage(),
      (stage.durationSec * 1000) / speed,
    );
    return () => window.clearTimeout(timerId);
  }, [
    state.arrived,
    state.stageIndex,
    state.mode,
    state.playing,
    voiceEnabled,
    speed,
    stage,
    maxIndex,
    controllerRef,
  ]);

  const handleSetMode = (mode: ExploreMode) => {
    if (mode === "manual") {
      cancelSpeechRef.current?.();
      stopNarration();
    }
    controllerRef.current?.setMode(mode);
  };

  const handleTogglePlay = () => {
    if (state.playing) {
      cancelSpeechRef.current?.();
      stopNarration();
    }
    controllerRef.current?.togglePlay();
  };

  const handleToggleVoice = () => {
    if (voiceEnabled) {
      cancelSpeechRef.current?.();
      stopNarration();
    }
    onToggleVoice();
  };

  return (
    <div className="pointer-events-auto flex w-full max-w-xl flex-col items-center gap-2">
      {/* Compact narrative card (toggleable via Text button) */}
      {textVisible && (
        <article className="w-full rounded-2xl border border-border bg-glass px-4 py-3 text-left backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[0.62rem] font-medium tracking-[0.16em] text-primary uppercase">
                {stage.index + 1} / {EXPLORE_STAGES.length}
              </span>
              <h2 className="font-display text-base font-medium tracking-[0.06em] text-primary sm:text-lg">
                {stage.title}
              </h2>
            </div>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase tabular-nums">
              {state.arrived ? stage.scaleLabel : "Flying…"}
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-foreground/90 sm:text-[0.8rem]">
            {stage.summary}
          </p>
          <p className="mt-1 text-[0.66rem] tracking-[0.08em] text-muted-foreground">
            {stage.fact}
          </p>
        </article>
      )}

      {/* Scrollable one-by-one planet, moon & deep-space selector */}
      <div className="flex w-full items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        {EXPLORE_STAGES.map((item) => {
          const active = item.index === state.stageIndex;
          return (
            <button
              key={item.id}
              ref={active ? activePillRef : null}
              type="button"
              onClick={() => controllerRef.current?.jumpToStage(item.index)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.62rem] tracking-[0.14em] uppercase transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-glass text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Auto / Manual mode, voice, text & transport controls */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <div
          role="group"
          aria-label="Explore mode"
          className="flex items-center rounded-full border border-border bg-glass p-0.5 backdrop-blur-md"
        >
          <button
            type="button"
            aria-pressed={state.mode === "auto"}
            onClick={() => handleSetMode("auto")}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.64rem] tracking-[0.14em] uppercase transition-colors ${
              state.mode === "auto"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="size-3" aria-hidden="true" />
            Auto
          </button>
          <button
            type="button"
            aria-pressed={state.mode === "manual"}
            onClick={() => handleSetMode("manual")}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.64rem] tracking-[0.14em] uppercase transition-colors ${
              state.mode === "manual"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Hand className="size-3" aria-hidden="true" />
            Manual
          </button>
        </div>

        <button
          type="button"
          aria-label="Previous stop"
          disabled={state.stageIndex === 0}
          onClick={() => controllerRef.current?.prevStage()}
          className="rounded-full border border-border bg-glass p-2 text-foreground backdrop-blur-md transition-colors hover:bg-accent disabled:opacity-40"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
        </button>

        {state.mode === "auto" && (
          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium tracking-[0.14em] text-primary-foreground uppercase shadow-moonlight transition-opacity hover:opacity-90"
          >
            {state.finished ? (
              <>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Replay
              </>
            ) : state.playing ? (
              <>
                <Pause className="size-3.5" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="size-3.5" aria-hidden="true" />
                Resume
              </>
            )}
          </button>
        )}

        <button
          type="button"
          aria-label="Next stop"
          disabled={state.stageIndex === maxIndex}
          onClick={() => controllerRef.current?.nextStage()}
          className="rounded-full border border-border bg-glass p-2 text-foreground backdrop-blur-md transition-colors hover:bg-accent disabled:opacity-40"
        >
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>

        {speechAvailable && (
          <button
            type="button"
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? "Mute voice narration" : "Enable voice narration"}
            title={voiceEnabled ? "Local voice narration on" : "Local voice narration muted"}
            onClick={handleToggleVoice}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[0.66rem] tracking-[0.14em] uppercase backdrop-blur-md transition-colors ${
              voiceEnabled
                ? "border-primary/50 bg-accent text-foreground"
                : "border-border bg-glass text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="size-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="size-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{voiceEnabled ? "Voice" : "Muted"}</span>
          </button>
        )}

        <button
          type="button"
          aria-pressed={textVisible}
          aria-label={textVisible ? "Hide explanation text" : "Show explanation text"}
          title={textVisible ? "Hide explanation text" : "Show explanation text"}
          onClick={onToggleText}
          className={`flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[0.66rem] tracking-[0.14em] uppercase backdrop-blur-md transition-colors ${
            textVisible
              ? "border-primary/50 bg-accent text-foreground"
              : "border-border bg-glass text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <FileText className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{textVisible ? "Text" : "Off"}</span>
        </button>

        {state.mode === "auto" && (
          <button
            type="button"
            onClick={onCycleSpeed}
            title="Change flight speed"
            className="min-w-11 rounded-full border border-border bg-glass px-2.5 py-1.5 text-[0.66rem] tracking-[0.14em] text-muted-foreground tabular-nums backdrop-blur-md transition-colors hover:bg-accent hover:text-foreground"
          >
            {speed}×
          </button>
        )}

        <span className="hidden rounded-full border border-border bg-glass px-2.5 py-1.5 text-[0.66rem] tracking-[0.14em] text-muted-foreground tabular-nums backdrop-blur-md sm:inline-block">
          {progressPct}%
        </span>
      </div>
    </div>
  );
}
