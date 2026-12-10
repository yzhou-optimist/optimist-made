# Architecture

## The three layers

```
 content/views.ts ──► state/store.ts ──► scene/Director.tsx ──► scene components ──► GPU
   (views, titles)       (what the visitor     (per frame: timelines,     (Bearing, Flow,
                        chose; React state)    easing, camera, cuts)      Backdrop, labels)
                              │
                              └──► ui/ (header, card, nav)  — ordinary React DOM
```

1. **Pure logic** (`geometry/`, `animation/`, `scene/framing.ts`) knows nothing about React or three.js. Each function
   takes numbers and returns numbers or plain arrays, so it can be unit tested in milliseconds without a browser.
2. **State** (`state/store.ts`) is a Zustand store: which view is on screen, which layout, which toggles, whether the
   tour is playing. Components subscribe to the slices they show and re-render only when those change.
3. **Rendering** (`scene/`) turns state into pixels with React Three Fiber.

## Why per-frame values are not React state

React re-renders a component when its state changes. At 60 frames a second, putting the camera position or a
shader's progress in React state would re-render the scene 60 times a second for nothing.

So the store holds *targets* (for example "section open: 1") and `scene/runtime.ts` holds the *current* values
(for example "section open: 0.37"). Every frame `Director` eases the current values toward the targets and writes
them into shader uniforms; the scene components read them in their own `useFrame`. React only re-renders when the
visitor actually changes something. React Three Fiber's docs call this pattern *transient updates*.

The store asks the scene to *start* an animation by bumping a counter (`introRun`, `process.run`, `cameraMove.run`).
`Director` watches the counter in an effect, notes the start time, and plays the timeline in the frame loop. The
timelines themselves are pure functions in `animation/timeline.ts`: given seconds since start, they return every
value, which makes them easy to test and to tune.

## Geometry

- A part is a closed cross-section in (radius, axial position), drawn counter-clockwise (`geometry/profiles.ts`).
  `scene/meshes.ts` cuts the outline at its corners (any turn sharper than 20°) and revolves each run between two
  corners on its own, then merges the results. Corners stay sharp, while a curve made of many short steps, like the
  spherical ball, shades smoothly. A test checks that every loop is counter-clockwise, because a
  clockwise loop turns the surface inside out.
- Tiles are hexagonal prisms placed in a hexagonal packing on a cylinder or an annular face
  (`geometry/tiles.ts`). All tiles of a part are one `InstancedMesh`: hundreds of tiles, one draw call. Tests check
  that no two tiles overlap and that each tile's face sits exactly on the running surface.

## Shaders

`scene/materials.ts` extends three.js's standard physical material with `onBeforeCompile`, which splices extra GLSL
into the built-in shader. That keeps three.js's lighting and reflections and adds:

- **Section caps.** The quarter section is two clipping planes. Clipping leaves the parts hollow, so you would see
  their insides. The trick: the materials render both sides, and any *back face* that is visible must be seen
  through a cut. Those fragments are painted a flat colour with a screen-space hatch, which reads as a solid cut
  face, like an engineering drawing.
- **Tiles in section.** A tile's side faces are buried in the matrix, so they are discarded unless the cut actually
  passes through that tile (the tile's centre is within one tile radius of a cut plane).
- **Build sequence.** Each tile has a random-ish `aOrder` attribute; as `uTiles` goes from 0 to 1 the vertex
  shader drops tiles into place in that order. `uFill` hides the matrix above a moving front (with a glow at the
  front), and `uGrind` turns surfaces from matte to polished behind the grinding ring.
- **Scan reveal.** Fragments beyond `uReveal` (world x) are discarded, so the parts appear behind a sweeping sheet.

## Layout on screen

`scene/framing.ts` pulls the camera back on tall screens and shifts the image with `setViewOffset` so the model
clears the text card: up on phones, right on wide screens.

## Things that are deliberately simple

- One bundle, no code splitting: the page is one view and three.js is most of the weight.
- Labels are HTML, positioned each frame by projecting a 3D point (`scene/LabelProjector.tsx`). That keeps text crisp and
  accessible, and avoids loading a font into WebGL.
- No router: the URL hash names the view, which is enough for sharing a link to one view.
