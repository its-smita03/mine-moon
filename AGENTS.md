# Project Guidelines

## Rendering Architecture
- **3D Moon (`src/components/MoonGlobe3D.tsx`)**: A `three.js` orthographic globe (plain `three`, dynamically imported inside `useEffect`), textured with NASA LRO equirectangular WebP color (`4096`/`8192`) and normal (`4096`) maps in `public/textures/`. Dragging rotates the globe; zooming adjusts orthographic camera zoom.
- **2D Full Moon (`src/components/FullMoon2D.tsx`, `?view=2d`)**: Draws a pre-baked near-side disc image (`public/textures/full-moon-disc-*.webp`) on a 2D canvas and never rotates.
- **3D Earth & Moon (`src/components/EarthMoon3D.tsx`, `?view=earth`)**: A `three.js` perspective scene with a rotating Earth (day/normal/roughness/clouds/night lights + Fresnel atmosphere) at center and a tidally locked Moon orbiting around an aspect-adaptive tilted path so the Moon looms forward out of the screen on both desktop and mobile viewports.
- **Cosmic Explore (`src/components/CosmicExplore3D.tsx`, `?view=explore`)**: A multi-scale `three.js` guided cosmic tour across 15 stages (India → Earth → Moon → Lunar Satellite → Solar System → Sun → Mercury → Venus → Mars → Jupiter → Saturn → Uranus → Neptune → Black Hole → Cosmic Web) paired with `src/components/ExploreOverlay.tsx` and arrive-then-speak narration.
- Only one of the four views is mounted at a time inside `src/components/MoonExplorer.tsx`, keeping WebGL contexts clean and isolated.
