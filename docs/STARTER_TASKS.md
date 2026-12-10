# Starter tasks

Features left open on purpose, roughly from smallest to largest. Each says where to look. Run `npm run dev`, change
something, and watch it update in the browser. Run `npm test` before you commit.

## Warm-ups

1. **Change the story.** Edit a title in `src/content/views.ts`. Move a camera (`camera`, `target`) and see
   where it lands. *Skills: reading a typed config.*
2. **Add a label.** Add an entry to `labels` on the `running` view, for example pointing at the gap.
   `at` is `[radius, axial position, angle°]`. *Skills: coordinate systems.*
3. **Try another accent colour.** `ACCENT` in `src/scene/materials.ts` and `--accent` in `src/styles.css`.
   Why are there two? Could there be one? *Skills: CSS variables, sharing constants.*

## Small features

4. **A "Reset camera" button.** After the visitor orbits away, bring the camera back to the view's position. Hint: the
   store already has `cameraMove`; what does bumping its `run` do? (`src/state/store.ts`, `src/scene/Director.tsx`)
5. **A progress bar for the tour.** Show how long until the next view. The hold times are in `src/ui/useTour.ts`.
   Write it with CSS animation, not a timer that re-renders every frame. Why does that matter?
6. **Keyboard shortcuts** for Separate (S), Section (C) and Spin (R), in `src/ui/useUrlAndKeys.ts`. Add a test for
   the store action each key calls.

## Medium

7. **A new layout.** Add another variant to `VARIANTS`, for example a bearing with two short wear bands on one long
   part. Write the cross-sections in `src/geometry/profiles.ts`, add it to `LayoutId`, and add tests: loops
   counter-clockwise, tiles on both halves.
8. **Measure the gap.** In the section view, draw a dimension line across the running gap with its value. Plain
   three.js lines inside the bearing group, or an HTML label like `src/ui/Labels.tsx`.
9. **Screenshot tests.** Add Playwright and a test that opens each `#view`, waits, and compares a screenshot
   with a saved one. Run it in CI. *Skills: end-to-end testing.*

## Larger

10. **Wear slider.** A slider that lowers the running surface and changes how the tiles and matrix look as it moves.
    Start in the fragment shader in `src/scene/materials.ts`. *Skills: GLSL, mapping an idea to visuals.*
11. **Performance budget.** Lazy-load the 3D scene with `React.lazy` so the text appears first, and measure the
    difference with Lighthouse. Write up what you found in this repo.
12. **A QC view.** You know inspection better than anyone. For example: a probe sweeping the bore, a tolerance band,
    a pass/fail readout. Make it your own; it is the best story for a portfolio.
