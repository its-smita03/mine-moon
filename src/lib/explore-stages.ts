export type ExploreStageId =
  | "india"
  | "earth"
  | "moon"
  | "satellite"
  | "solar-system"
  | "sun"
  | "mercury"
  | "venus"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"
  | "black-hole"
  | "cosmic-web";

export type ExploreMode = "auto" | "manual";

export type ExploreStage = {
  id: ExploreStageId;
  index: number;
  title: string;
  shortLabel: string;
  scaleLabel: string;
  summary: string;
  fact: string;
  durationSec: number;
};

export const EXPLORE_STAGES: readonly ExploreStage[] = [
  {
    id: "india",
    index: 0,
    title: "India — Where Our Gaze Begins",
    shortLabel: "India",
    scaleLabel: "~1,800 km",
    summary:
      "Rising above the Indian subcontinent, from the snow-crowned Himalayas to the southern cape, we begin zooming outward through Earth's thin blue veil.",
    fact: "20.6° N, 78.9° E · Home to ISRO's lunar & deep-space missions",
    durationSec: 5.0,
  },
  {
    id: "earth",
    index: 1,
    title: "Planet Earth",
    shortLabel: "Earth",
    scaleLabel: "12,742 km",
    summary:
      "Our spinning blue marble turns once every 24 hours at a 23.4° tilt, wrapped in swirling cloud systems, liquid oceans, and glowing night-side cities.",
    fact: "149.6M km from the Sun · 1 Moon · Liquid water & life",
    durationSec: 5.0,
  },
  {
    id: "moon",
    index: 2,
    title: "Earth & The Moon",
    shortLabel: "Moon",
    scaleLabel: "384,400 km",
    summary:
      "The Moon glides along its tilted orbit 384,400 km away, keeping one cratered face locked toward Earth while driving our ocean tides.",
    fact: "Diameter 3,474 km · Stabilizes Earth's axial tilt and climate",
    durationSec: 5.0,
  },
  {
    id: "satellite",
    index: 3,
    title: "Lunar Orbiter Satellite",
    shortLabel: "Satellite",
    scaleLabel: "~100 km Orbit",
    summary:
      "Robotic orbiters like Chandrayaan-2 and LRO skim just 100 km above the Moon, sweeping high-gain antennas and sensors over shadowed polar craters.",
    fact: "Maps lunar water ice, gravity anomalies & landing sites",
    durationSec: 5.0,
  },
  {
    id: "solar-system",
    index: 4,
    title: "The Solar System",
    shortLabel: "Solar System",
    scaleLabel: "~9 Billion km",
    summary:
      "Pulling past Earth's orbit, our entire Solar System opens up—the Sun, eight planets, the asteroid belt, and hundreds of orbiting moons.",
    fact: "8 planets · 290+ known moons · Drag or tap any planet to visit",
    durationSec: 5.5,
  },
  {
    id: "sun",
    index: 5,
    title: "The Sun",
    shortLabel: "Sun",
    scaleLabel: "1.39M km",
    summary:
      "At the heart of our system burns a G-type main-sequence star fusing 600 million tons of hydrogen into helium every second.",
    fact: "Surface ~5,500 °C · Holds 99.86% of the Solar System's mass",
    durationSec: 5.0,
  },
  {
    id: "mercury",
    index: 6,
    title: "Mercury",
    shortLabel: "Mercury",
    scaleLabel: "4,879 km",
    summary:
      "The smallest and innermost planet races around the Sun in just 88 days, scarred by ancient impact craters and extreme day-to-night temperature swings.",
    fact: "0 Moons · 58M km from Sun · Swings from 430 °C to -180 °C",
    durationSec: 5.0,
  },
  {
    id: "venus",
    index: 7,
    title: "Venus",
    shortLabel: "Venus",
    scaleLabel: "12,104 km",
    summary:
      "Shrouded beneath thick golden sulfuric-acid clouds, Venus spins backward and traps runaway greenhouse heat hotter than Mercury.",
    fact: "0 Moons · Surface ~465 °C · Rotates backward every 243 Earth days",
    durationSec: 5.0,
  },
  {
    id: "mars",
    index: 8,
    title: "Mars & Its Moons",
    shortLabel: "Mars",
    scaleLabel: "6,779 km",
    summary:
      "Iron-oxide dust paints the Red Planet, home to Olympus Mons and polar ice caps, orbited closely by two small rocky moons, Phobos and Deimos.",
    fact: "2 Moons (Phobos & Deimos) · Day length 24h 37m",
    durationSec: 5.5,
  },
  {
    id: "jupiter",
    index: 9,
    title: "Jupiter & Galilean Moons",
    shortLabel: "Jupiter",
    scaleLabel: "139,820 km",
    summary:
      "The Solar System's largest giant churns with ammonia cloud belts and the Great Red Spot, escorted by Io, Europa, Ganymede, and Callisto.",
    fact: "95 Moons · Europa hides a global saltwater ocean under ice",
    durationSec: 5.5,
  },
  {
    id: "saturn",
    index: 10,
    title: "Saturn, Rings & Moons",
    shortLabel: "Saturn",
    scaleLabel: "116,460 km",
    summary:
      "Dazzling rings of water ice span 282,000 km across Saturn's equator, orbited by hazy orange Titan and ice-geyser world Enceladus.",
    fact: "146 Moons · Titan has liquid methane rivers and thick skies",
    durationSec: 5.5,
  },
  {
    id: "uranus",
    index: 11,
    title: "Uranus & Its Rings",
    shortLabel: "Uranus",
    scaleLabel: "50,724 km",
    summary:
      "Methane gas gives this ice giant its pale cyan glow as it rolls sideways on a 98° tilt, circled by faint dark rings and moon Titania.",
    fact: "28 Moons · Coldest planetary atmosphere at -224 °C",
    durationSec: 5.0,
  },
  {
    id: "neptune",
    index: 12,
    title: "Neptune & Triton",
    shortLabel: "Neptune",
    scaleLabel: "49,244 km",
    summary:
      "Swept by supersonic winds over 2,000 km/h, deep-blue Neptune anchors the outer planets alongside nitrogen-geyser moon Triton.",
    fact: "16 Moons · Triton orbits backward around Neptune",
    durationSec: 5.0,
  },
  {
    id: "black-hole",
    index: 13,
    title: "Black Holes",
    shortLabel: "Black Hole",
    scaleLabel: "Event Horizon",
    summary:
      "Where massive stars collapse, gravity curves space so sharply that not even light escapes—surrounded by a superheated, lensed accretion disk.",
    fact: "Sagittarius A* anchors our galaxy at 4 million solar masses",
    durationSec: 5.5,
  },
  {
    id: "cosmic-web",
    index: 14,
    title: "The Observable Universe",
    shortLabel: "Cosmic Web",
    scaleLabel: "93B ly",
    summary:
      "At cosmic scales, matter weaves into luminous dark-matter filaments and superclusters—a vast glowing web stretched around immense dark voids.",
    fact: "Stretches across 93 billion light-years of observable space",
    durationSec: 5.5,
  },
] as const;

export const TOTAL_EXPLORE_STAGES = EXPLORE_STAGES.length;

/** Total timeline normalized in stage-index units [0 .. N - 1]. */
export function getStageForProgress(progress: number): {
  stage: ExploreStage;
  nextStage: ExploreStage;
  localT: number;
} {
  const maxIdx = EXPLORE_STAGES.length - 1;
  const clamped = Math.min(maxIdx, Math.max(0, progress));
  const idx = Math.min(maxIdx, Math.floor(clamped + 0.0001));
  const nextIdx = Math.min(maxIdx, idx + 1);
  return {
    stage: EXPLORE_STAGES[idx]!,
    nextStage: EXPLORE_STAGES[nextIdx]!,
    localT: clamped - Math.floor(clamped),
  };
}
