/**
 * Illustrative sizes in scene units (1 unit is roughly 100 mm).
 * None of these come from a real part: they are chosen so the layers read well on screen.
 */
export const D = {
  /** male bore radius */
  bore: 0.34,
  /** male pocket floor, under the wear layer */
  malePocket: 0.44,
  /** male running surface */
  maleOD: 0.47,
  /** radial running gap, exaggerated so it can be seen */
  gap: 0.004,
  /** female pocket, behind the wear layer */
  femalePocket: 0.504,
  /** female outside radius */
  femaleOD: 0.62,
  chamfer: 0.015,
} as const;

/** female running surface (the bore) */
export const FEMALE_BORE = D.maleOD + D.gap;

/** Hexagonal carbide tile: width across flats, gap between tiles, thickness. Generic, not a production layout. */
export const TILE = { flat: 0.04, gap: 0.0065, thickness: 0.021 } as const;
export const TILE_CIRCUMRADIUS = TILE.flat / Math.sqrt(3);
export const TILE_PITCH = TILE.flat + TILE.gap;
/** distance between tile rows in a hexagonal packing */
export const TILE_ROW = (TILE_PITCH * Math.sqrt(3)) / 2;

/** Helical flush grooves: how many, how fast they wind along the axis, and the fraction of the turn they take. */
export const GROOVES = { count: 6, helix: 0.9, width: 0.2 } as const;
