import { describe, expect, it } from "vitest";

import { EXPLORE_STAGES, TOTAL_EXPLORE_STAGES, getStageForProgress } from "@/lib/explore-stages";

describe("explore-stages", () => {
  it("contains all 15 stops without stars, galaxies, or multiverse", () => {
    expect(TOTAL_EXPLORE_STAGES).toBe(15);
    expect(EXPLORE_STAGES[0]?.id).toBe("india");
    expect(EXPLORE_STAGES.some((s) => s.id === "jupiter")).toBe(true);
    expect(EXPLORE_STAGES.some((s) => s.id === "saturn")).toBe(true);
    expect(EXPLORE_STAGES.some((s) => s.id === "black-hole")).toBe(true);
    expect(EXPLORE_STAGES.at(-1)?.id).toBe("cosmic-web");
  });

  it("clamps and resolves stage progress safely", () => {
    expect(getStageForProgress(-2).stage.id).toBe("india");
    expect(getStageForProgress(4.3).stage.id).toBe("solar-system");
    expect(getStageForProgress(10.2).stage.id).toBe("saturn");
    expect(getStageForProgress(99).stage.id).toBe("cosmic-web");
  });
});
