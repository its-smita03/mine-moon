# 🌙 MY MOON WORLD

> **Created by Smita Power**

### 🚀 Live Website
**[🌐[ Explore MY MOON WORLD](https://mine-moon.onrender.com)](PASTE_YOUR_LIVE_WEBSITE_LINK_HERE)**

**[📂 View Source Code on GitHub](https://github.com/its-smita03/mine-moon)**

An interactive virtual lunar and Earth–Moon observatory built with React, TanStack Start, TypeScript, Tailwind CSS, and Three.js. Observe high-resolution NASA-grade lunar and planetary surfaces under a seeded twinkling night sky, switch seamlessly between 3D and 2D modes, and watch the Moon orbit Earth in true 3D perspective.

---

## ✨ Features

- **3D Moon (`/`):** Interactive orthographic Three.js Moon globe using 4K/8K equirectangular color and 4K normal maps. Drag to rotate, scroll or pinch to inspect crater walls, and double-click to zoom in.
- **2D Full Moon (`/?view=2d`):** High-resolution near-side full Moon disc rendered on an HTML5 2D canvas with soft moonlight bloom, smooth zoom, and constrained panning.
- **3D Earth & Moon (`/?view=earth`):** Perspective Three.js scene with a rotating, axially tilted Earth (`23.44°`) at the center, terrain relief, ocean/land specular roughness, drifting clouds, night-side city lights, and atmospheric glow, while the tidally locked Moon sweeps around an inclined orbit.
- **Cosmic Explore (`/?view=explore`):** Auto and Manual guided exploration with local browser voice narration and Text on/off controls. Explore India, Earth, Moon, Solar System, planets, Black Holes and Cosmic Web.
- **View Inspector & Custom Defaults:** Inspect live zoom, position and direction or save your own default framing.
- **Responsive PC & Mobile Controls:** Adaptive camera framing, field of view and pixel-ratio capping.
- **Seeded Starfield:** Multi-layered twinkling stars and diffraction-spiked bright stars.

---

## 🏗️ Project Architecture

```text
├── public/
│   ├── favicon.ico
│   ├── robots.txt
│   └── textures/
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
│       └── planets/
├── src/
│   ├── components/
│   │   ├── MoonExplorer.tsx
│   │   ├── MoonGlobe3D.tsx
│   │   ├── FullMoon2D.tsx
│   │   ├── EarthMoon3D.tsx
│   │   ├── CosmicExplore3D.tsx
│   │   ├── ExploreOverlay.tsx
│   │   ├── ViewInspector.tsx
│   │   └── Starfield.tsx
│   ├── lib/
│   │   ├── explore-stages.ts
│   │   ├── planet-textures.ts
│   │   ├── textures.ts
│   │   ├── view-defaults.ts
│   │   ├── viewport-input.ts
│   │   ├── error-capture.ts
│   │   └── error-page.ts
│   ├── routes/
│   │   ├── __root.tsx
│   │   └── index.tsx
│   ├── test/
│   ├── router.tsx
│   ├── routeTree.gen.ts
│   ├── server.ts
│   ├── start.ts
│   └── styles.css
├── vite.config.ts
├── vitest.config.ts
├── eslint.config.js
└── package.json
```

---

## 💻 How to Run Locally

### Prerequisites
- Node.js `>= 20` (recommended LTS)
- npm `>= 10`

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/its-smita03/mine-moon.git
cd mine-moon
npm install
```

### 2. Start Development Server

```bash
npm run dev
```

Open the local URL printed in your terminal.

- `/` — 3D Moon
- `/?view=2d` — 2D Full Moon
- `/?view=earth` — Earth & Moon
- `/?view=explore` — Cosmic Explore

### 3. Production Build

```bash
npm run build
npm run preview
```

### 4. Quality Checks

```bash
npx tsc --noEmit
npm run lint
npm test
npm run format
```

---

## 🎮 Controls

| Action | Desktop | Mobile |
|---|---|---|
| Rotate / Orbit / Pan | Click & drag | One-finger drag |
| Zoom In / Out | Mouse wheel | Two-finger pinch |
| Quick Zoom In | Double-click | Double-tap |
| Reset Camera | Reset Zoom / Reset View | Reset Zoom / Reset View |

---

## 🙏 Credits

- **Created by Smita Power**
- Lunar elevation and color maps: NASA Lunar Reconnaissance Orbiter (LRO).
- Earth surface, relief, cloud and night-light textures: NASA Visible Earth / Blue Marble public-domain maps.
- Solar System planetary and ring textures: [Solar System Scope](https://www.solarsystemscope.com/textures/) under CC BY 4.0.

---

<p align="center">
  🌙 **MY MOON WORLD** 🌍
  <br/>
  <i>Explore the Moon. Discover Earth. Experience the Cosmos.</i>
  <br/><br/>
  **Created with passion by Smita Power ❤️**
</p>
