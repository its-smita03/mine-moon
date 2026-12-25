import type { ExploreStage } from "@/lib/explore-stages";

let cachedVoice: SpeechSynthesisVoice | null = null;
// Keep module ref so Chrome/Edge does not garbage-collect utterances before onend fires
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeTimerId: number | null = null;

function clearTimers() {
  if (activeTimerId !== null && typeof window !== "undefined") {
    window.clearTimeout(activeTimerId);
    activeTimerId = null;
  }
}

function pickPreferredVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length > 0 ? english : voices;

  const preferredKeywords = ["natural", "aria", "jenny", "samantha", "daniel", "google"];
  for (const kw of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return pool.find((v) => v.localService) ?? pool[0] ?? null;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

export function stopNarration(): void {
  clearTimers();
  activeUtterance = null;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis teardown errors in restricted environments
  }
}

export function formatStageNarration(stage: ExploreStage): string {
  const clean = (text: string) =>
    text
      .replace(/\s*—\s*/g, ", ")
      .replace(/\s*·\s*/g, ". ")
      .trim();
  return `${clean(stage.title)}. ${clean(stage.summary)} ${clean(stage.fact)}.`;
}

type SpeakOptions = {
  speed?: number;
  fallbackMs?: number;
  onComplete?: () => void;
};

/**
 * Speaks a stage explanation using the local browser voice and invokes `onComplete`
 * strictly after speech finishes (with fallback timers if blocked or dropped).
 * Returns a cancel function.
 */
export function speakStageNarration(stage: ExploreStage, options: SpeakOptions = {}): () => void {
  const { speed = 1, fallbackMs = stage.durationSec * 1000, onComplete } = options;
  let settled = false;
  let started = false;
  let postDelayId: number | null = null;
  let safetyId: number | null = null;
  let probeId: number | null = null;

  const cleanup = () => {
    settled = true;
    if (postDelayId !== null) window.clearTimeout(postDelayId);
    if (safetyId !== null) window.clearTimeout(safetyId);
    if (probeId !== null) window.clearTimeout(probeId);
    clearTimers();
  };

  const finish = (delayMs = 550) => {
    if (settled) return;
    settled = true;
    if (safetyId !== null) window.clearTimeout(safetyId);
    if (probeId !== null) window.clearTimeout(probeId);
    if (onComplete) {
      if (delayMs <= 0) {
        onComplete();
      } else {
        postDelayId = window.setTimeout(onComplete, delayMs);
      }
    }
  };

  if (!isSpeechSupported()) {
    if (onComplete) {
      activeTimerId = window.setTimeout(() => finish(0), fallbackMs / speed);
    }
    return cleanup;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    clearTimers();

    const text = formatStageNarration(stage);
    const utterance = new window.SpeechSynthesisUtterance(text);
    activeUtterance = utterance;

    if (!cachedVoice) {
      cachedVoice = pickPreferredVoice(synth.getVoices());
    }
    if (cachedVoice) {
      utterance.voice = cachedVoice;
    }
    utterance.lang = cachedVoice?.lang ?? "en-US";
    utterance.rate = speed <= 1 ? 1 : speed <= 1.5 ? 1.15 : 1.28;
    utterance.pitch = 1;
    utterance.volume = 0.95;

    utterance.onstart = () => {
      started = true;
    };
    utterance.onend = () => {
      if (activeUtterance === utterance) activeUtterance = null;
      finish(600);
    };
    utterance.onerror = () => {
      if (activeUtterance === utterance) activeUtterance = null;
      finish(fallbackMs / speed);
    };

    synth.speak(utterance);

    // If browser blocks autoplay before user interaction, fall back to reading dwell time
    probeId = window.setTimeout(() => {
      if (!settled && !started && !synth.speaking && !synth.pending) {
        activeTimerId = window.setTimeout(() => finish(0), fallbackMs / speed);
      }
    }, 800);

    // Safety cap in case a platform speech engine drops onend
    const words = text.split(/\s+/).length;
    const maxSpeechMs = Math.max(12000, Math.round((words * 620) / speed));
    safetyId = window.setTimeout(() => {
      if (activeUtterance === utterance) activeUtterance = null;
      finish(300);
    }, maxSpeechMs);
  } catch {
    if (onComplete) {
      activeTimerId = window.setTimeout(() => finish(0), fallbackMs / speed);
    }
  }

  return () => {
    cleanup();
    stopNarration();
  };
}

export function warmUpVoices(): () => void {
  if (!isSpeechSupported()) return () => {};
  const synth = window.speechSynthesis;
  const update = () => {
    cachedVoice = pickPreferredVoice(synth.getVoices());
  };
  update();
  synth.addEventListener?.("voiceschanged", update);
  return () => {
    synth.removeEventListener?.("voiceschanged", update);
  };
}
