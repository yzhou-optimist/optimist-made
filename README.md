# Infiltrated carbide: an interactive 3D study

A guided 3D page built around a tiled carbide wear surface on a radial bearing. Orbit the model, cut it open,
spin it, watch the surface being built, and switch between layouts.

**Stack:** React 19 · TypeScript · Vite · React Three Fiber (three.js) · Zustand · Vitest · GitHub Actions

All geometry is generated in code from made-up numbers.

## What it shows

| View | Hash | What happens |
| --- | --- | --- |
| Wear surface | `#overview` | Opening scan: outlines draw in, a light sheet reveals the solids |
| Tiled face | `#surface` | Close-up with callouts |
| Build | `#infiltrated` | Tiles drop in, the matrix fills, a grinding pass |
| Section | `#section` | Quarter section with hatched cut faces, like a drawing |
| Running | `#running` | Inner part spins, particles run through the gap |
| Layouts | `#layouts` | Morphs between journal, radial + thrust, grooved, stacked, nested (three interleaved gaps), spherical (tiled ball in a tiled cup) and gyro (concentric tiled spheres, each tumbling on its own axis) |

Controls: drag to orbit, scroll to zoom, arrow keys or the dots to change view, Separate / Section / Spin in the header.

## Run it

Needs Node 20.19+ or 22.12+.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. Other scripts:

| Script | Does |
| --- | --- |
| `npm test` | Unit tests (geometry, timelines, framing, state) |
| `npm run typecheck` | TypeScript, no output files |
| `npm run lint` | oxlint |
| `npm run build` | Type check, then a production build in `dist/` |
| `npm run preview` | Serve `dist/` locally |

## How it is built

The short version: **pure functions make the shapes, a store holds what the visitor chose, and one frame loop turns
both into pixels.**

```
src/
  content/views.ts      the chapters: text, camera, scene settings. Start here to change the story.
  geometry/             pure TypeScript, no three.js: cross-sections, tile placement, sizes   (unit tested)
  animation/timeline.ts pure timing: where every animated value is at time t                (unit tested)
  state/store.ts        Zustand store: current view, layout, toggles, tour                  (unit tested)
  scene/                React Three Fiber components, materials and shaders
  ui/                   plain React DOM: header, chapter card, nav, labels
```

Some decisions worth reading about are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): why per-frame values stay out
of React, how the section caps are drawn, how the build sequence runs on the GPU.

## Ideas to build next

[docs/STARTER_TASKS.md](docs/STARTER_TASKS.md) lists features, from small to large, each with the files to look at.

## Deploying

CI (`.github/workflows/ci.yml`) type-checks, lints, tests and builds on every push. To publish on GitHub Pages, turn on
Pages (Settings → Pages → Source: GitHub Actions) and run the *Deploy to GitHub Pages* workflow by hand.
