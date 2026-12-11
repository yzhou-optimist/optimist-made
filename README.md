# Infiltrated carbide: an interactive 3D study

A guided 3D page in two acts. **Bearing:** a tiled carbide wear surface on a radial bearing; orbit it, cut it open,
spin it, watch the surface being built, switch between layouts. **Drilling:** a steerable drilling motor, from the
bit up to the power section, with the well it is drilling.

**Stack:** React 19 · TypeScript · Vite · React Three Fiber (three.js) · Zustand · Vitest · GitHub Actions

All geometry is generated in code from made-up numbers.

## What it shows

Act 1, Bearing:

| View | Hash | What happens |
| --- | --- | --- |
| Wear surface | `#overview` | Opening scan: outlines draw in, a light sheet reveals the solids |
| Tiled face | `#surface` | Close-up with callouts |
| Build | `#infiltrated` | Tiles drop in, the matrix fills, a grinding pass |
| Section | `#section` | Quarter section with hatched cut faces, like a drawing |
| Running | `#running` | Inner part spins, particles run through the gap |
| Layouts | `#layouts` | Morphs between journal, radial + thrust, grooved, stacked, nested (three interleaved gaps), spherical (tiled ball in a tiled cup) and gyro (concentric tiled spheres, each tumbling on its own axis) |

Act 2, Drilling (the tool lies along the screen, bit on the left):

| View | Hash | What happens |
| --- | --- | --- |
| Downhole | `#downhole` | The whole tool in its hole, and the well path curving up to the surface |
| Bit | `#bit` | Six spiral blades with diamond cutters, nozzles, mud coming back up the annulus |
| Bearings | `#bearings` | Section through the bearing section: tiled radial journals and a tiled thrust stack |
| Bend | `#bend` | The fixed bend in the housing, and the jointed shaft that carries the drive through it |
| Power | `#power` | Section through the power section: a 6-lobe helical rotor rolling inside a 7-lobe stator |
| Steer | `#steer` | Slide: the bend holds still and the path ahead curves. Rotate: the whole tool turns and it runs straight |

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
                        drill.ts, motor.ts and mesh.ts build the drilling motor
  animation/            pure timing (timeline.ts), steering (steer.ts), mud paths (mud.ts)  (unit tested)
  state/store.ts        Zustand store: current view, layout, toggles, tour                  (unit tested)
  scene/                React Three Fiber components, materials and shaders; scene/drill/ is act 2
  ui/                   plain React DOM: header, chapter card, nav, labels
```

Some decisions worth reading about are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): why per-frame values stay out
of React, how the section caps are drawn, how the build sequence runs on the GPU.

## Ideas to build next

[docs/STARTER_TASKS.md](docs/STARTER_TASKS.md) lists features, from small to large, each with the files to look at.

## Deploying

CI (`.github/workflows/ci.yml`) type-checks, lints, tests and builds on every push. To publish on GitHub Pages, turn on
Pages (Settings → Pages → Source: GitHub Actions) and run the *Deploy to GitHub Pages* workflow by hand.
