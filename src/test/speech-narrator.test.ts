import { describe, expect, it, vi } from "vitest";

import { EXPLORE_STAGES } from "@/lib/explore-stages";
import {
  formatStageNarration,
  isSpeechSupported,
  speakStageNarration,
  stopNarration,
} from "@/lib/speech-narrator";

describe("speech-narrator", () => {
  it("formats stage narration cleanly without punctuation symbols", () => {
    const narration = formatStageNarration(EXPLORE_STAGES[0]!);
    expect(narration).toContain("India, Where Our Gaze Begins");
    expect(narration).not.toContain("—");
    expect(narration).not.toContain("·");
  });

  it("checks speech support, cancels safely, and invokes fallback completion", () => {
    vi.useFakeTimers();
    expect(typeof isSpeechSupported()).toBe("boolean");
    expect(() => stopNarration()).not.toThrow();

    const onComplete = vi.fn();
    const cancel = speakStageNarration(EXPLORE_STAGES[0]!, { fallbackMs: 1000, onComplete });
    vi.advanceTimersByTime(1000);
    expect(onComplete).toHaveBeenCalledTimes(1);
    cancel();
    vi.useRealTimers();
  });
});
