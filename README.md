# 🌙 MY MOON WORLD

> **Created by Smita Powar**

### 🚀 Live Website

**[🌐 Explore MY MOON WORLD](https://mine-moon.onrender.com)**

**[📂 View Source Code on GitHub](https://github.com/its-smita03/mine-moon)**

An interactive virtual lunar and Earth–Moon observatory built with React, TanStack Start, TypeScript, Tailwind CSS, and Three.js. Observe high-resolution NASA-grade lunar and planetary surfaces under a seeded twinkling night sky, switch seamlessly between 3D and 2D modes, and watch the Moon orbit Earth in true 3D perspective.

---

## Features

- **3D Moon (`/`):** Interactive orthographic Three.js Moon globe using 4K/8K equirectangular color and 4K normal maps. Drag to rotate, scroll or pinch to inspect crater walls, and double-click to zoom in.
- **2D Full Moon (`/?view=2d`):** High-resolution near-side full Moon disc rendered on an HTML5 2D canvas with soft moonlight bloom, smooth zoom, and constrained panning.
- **3D Earth & Moon (`/?view=earth`):** Perspective Three.js scene with a rotating, axially tilted Earth (`23.44°`) at the center—complete with terrain normal relief, ocean/land specular roughness, drifting clouds, night-side city lights, and atmospheric Rayleigh rim glow—while the tidally locked Moon sweeps around an inclined orbit that brings it toward the viewer on both desktop and mobile screens.
- **Cosmic Explore (`/?view=explore`):** Supports both **Auto** guided flight and **Manual** one-by-one exploration with local browser voice narration (`speechSynthesis`) and a **Text** on/off toggle—rising from **India** → **Earth** → **Moon** → **Lunar Orbiter Satellite** → **Solar System Overview** → **Sun, Mercury, Venus, Mars & Moons, Jupiter & Galilean Moons, Saturn & Rings/Moons, Uranus, Neptune & Triton** → **Black Holes** → **Cosmic Web**. In Auto mode, the camera arrives at each body first, speaks the full explanation, and advances only after narration finishes. Tap any planet directly in 3D or use the chapter strip to visit it up close.
- **View Inspector & Custom Defaults:** Tap the `ZOOM` pill in 3D Moon, 2D Full Moon, or Earth mode to inspect live zoom, position, and direction or save your own default framing.
- **Responsive PC & Mobile Controls:** Adaptive camera framing, field of view, and pixel-ratio capping for crisp rendering across wide monitors and portrait smartphones.
- **Seeded Starfield:** Multi-layered twinkling stars and diffraction-spiked bright stars drawn deterministically on canvas.

---

## Project Architecture

```text
├── public/
│   ├── favicon.ico
│   ├── robots.txt
│   └── textures/                   # Self-hosted WebP planetary & lunar maps
│       ├── moon-globe-color-4096.webp
│       ├── moon-globe-color-8192.webp
│       ├── moon-globe-normal-4096.webp
│       ├── full-moon-disc-1536.webp
│       ├── full-moon-disc-3072.webp
│       ├── earth-day-2048.webp
│       ├── earth-day-4096.webp
│       ├── earth-normal-2048.webp
│       ├── earth-roughness-2048.webp
│       ├── earth-clouds-1024.webp
│       ├── earth-night-2048.webp
│       └── planets/                # 2K NASA/SSS planetary & ring textures
│           ├── sun-2048.webp
│           ├── mercury-2048.webp
│           ├── venus-2048.webp
│           ├── mars-2048.webp
│           ├── jupiter-2048.webp
│           ├── saturn-2048.webp
│           ├── saturn-ring.webp
│           ├── uranus-2048.webp
│           └── neptune-2048.webp
├── src/
│   ├── components/
│   │   ├── MoonExplorer.tsx        # Observatory shell, mode switcher, zoom HUD & credits
│   │   ├── MoonGlobe3D.tsx         # 3D orthographic Moon WebGL scene
│   │   ├── FullMoon2D.tsx          # 2D canvas full Moon disc renderer
│   │   ├── EarthMoon3D.tsx         # 3D perspective Earth-Moon orbital scene
│   │   ├── CosmicExplore3D.tsx     # Multi-scale cosmic tour engine (India to Multiverse)
│   │   ├── ExploreOverlay.tsx      # Story card, chapter scrubber & playback controls
│   │   ├── ViewInspector.tsx       # Live zoom, position & direction readout + Set Default
│   │   └── Starfield.tsx           # Multi-layer twinkling night-sky backdrop
│   ├── lib/
│   │   ├── explore-stages.ts       # 10 cosmic tour stops, scale labels & descriptions
│   │   ├── planet-textures.ts      # Procedural Solar System planet, ring & star textures
│   │   ├── textures.ts             # Texture registry, progressive capability & halo helpers
│   │   ├── view-defaults.ts        # Persistent per-mode view default storage
│   │   ├── viewport-input.ts       # Shared wheel, pointer drag, pinch & double-click handler
│   │   ├── error-capture.ts        # Server-side error stack preservation
│   │   └── error-page.ts           # Fallback SSR 500 HTML page
│   ├── routes/
│   │   ├── __root.tsx              # Document shell, metadata & font loading
│   │   └── index.tsx               # Root route with ?view=2d|earth search validation
│   ├── test/
│   │   ├── setup.ts
│   │   └── app-routing.test.tsx
│   ├── router.tsx                  # Per-request TanStack Router & QueryClient factory
│   ├── routeTree.gen.ts            # Auto-generated TanStack route tree
│   ├── server.ts                   # SSR fetch entry with error normalization
│   ├── start.ts                    # TanStack Start request & CSRF middleware
│   └── styles.css                  # Tailwind v4 theme tokens & observatory gradients
├── vite.config.ts                  # Vite + Tailwind v4 + TanStack Start + Nitro
├── vitest.config.ts                # Vitest + jsdom configuration
├── eslint.config.js                # ESLint + TypeScript + Prettier rules
└── package.json
```

---

## How to Run Locally

### Prerequisites

- **Node.js** `>= 20` (recommended LTS)
- **npm** `>= 10`

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/its-smita03/mine-moon.git
cd mine-moon-main
npm install
```

### 2. Start the Development Server

```bash
npm run dev
```

Open the local URL printed in your terminal (typically `http://localhost:3000` or `http://localhost:5173`):

- `http://localhost:3000/` — **3D Moon**
- `http://localhost:3000/?view=2d` — **2D Full Moon**
- `http://localhost:3000/?view=earth` — **Earth & Moon**
- `http://localhost:3000/?view=explore` — **Cosmic Explore**

### 3. Build and Preview for Production

```bash
npm run build
npm run preview
```

### 4. Quality Checks

```bash
npx tsc --noEmit   # TypeScript typecheck
npm run lint       # ESLint + Prettier check
npm test           # Vitest unit & routing tests
npm run format     # Auto-format with Prettier
```

---

## Controls

| Action | Desktop | Mobile / Touch |
| --- | --- | --- |
| Rotate / Orbit / Pan | Click & drag | One-finger drag |
| Zoom In / Out | Mouse wheel or trackpad pinch | Two-finger pinch |
| Quick Zoom In | Double-click | Double-tap |
| Reset Camera | **Reset Zoom** / **Reset View** button | **Reset Zoom** / **Reset View** button |

---

## Credits

- **Created by Smita Powar**
- Lunar elevation & color maps sourced from NASA Lunar Reconnaissance Orbiter (LRO) imagery.
- Earth surface, relief, cloud, and night-light textures adapted from NASA Visible Earth / Blue Marble public-domain planetary maps.
- Solar System planetary & ring maps (Sun, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune) sourced from [Solar System Scope](https://www.solarsystemscope.com/textures/) under CC BY 4.0.

---

<p align="center">
  🌙 **MY MOON WORLD** 🌍
  <br/>
  <i>Explore the Moon. Discover Earth. Experience the Cosmos.</i>
  <br/><br/>
  **Created with passion by Smita Powar ❤️**
</p>
