import {
  AdditiveBlending, Color, DoubleSide, FrontSide, MeshBasicMaterial, MeshPhysicalMaterial, ShaderMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { GROOVES, TILE_REACH, D } from '../geometry/dimensions';
import { FINISHED, runtime, type ProcessUniforms } from './runtime';

export const ACCENT = 0x9fd4ff;

/** Shader branch per material: 0 steel, 1 matrix, 2 tiles. */
const KIND = { steel: 0, matrix: 1, tiles: 2 } as const;
type Kind = keyof typeof KIND;

export interface SolidSpec {
  kind: Kind;
  color: number;
  metalness: number;
  roughness: number;
  clearcoat?: number;
  /** flat colour of the cut face when the section is open */
  capColor: number;
  /** hatch spacing on the cut face in pixels, 0 for none */
  hatch: number;
  hatchDirection?: 1 | -1;
  envMapIntensity?: number;
  /** pushes the matrix behind the tiles so they do not flicker where they touch */
  polygonOffset?: number;
  /** radius of the surface that is "empty" before infiltration (steel pocket floor) or carries grooves (matrix) */
  rout?: number;
}

/** sRGB hex to a vec3 in output space (cap colours are written after tone mapping) */
const outputColor = (hex: number) => new Color(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
const glsl = (x: number, digits = 4) => x.toFixed(digits);

/**
 * A MeshPhysicalMaterial with a few additions spliced into three.js's own shader:
 * - scan-sheet reveal: discard fragments past runtime.reveal (world x)
 * - section caps: back faces seen through the clipping planes are painted flat with a hatch, like a drawing
 * - build sequence: tiles drop in, the matrix fills up to a front, ground surfaces go from matte to polished
 * - fresnel rim in the accent colour on carbide
 */
export function createSolidMaterial(spec: SolidSpec, process: ProcessUniforms = FINISHED): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: spec.color, metalness: spec.metalness, roughness: spec.roughness,
    clearcoat: spec.clearcoat ?? 0, clearcoatRoughness: 0.25, side: DoubleSide, envMapIntensity: spec.envMapIntensity ?? 1,
    clippingPlanes: runtime.cutPlanes, clipIntersection: true,
    polygonOffset: !!spec.polygonOffset, polygonOffsetFactor: spec.polygonOffset ?? 0, polygonOffsetUnits: (spec.polygonOffset ?? 0) * 2,
  });
  // tile meshes carry per-tile attributes; the define switches the shader code that reads them
  if (spec.kind === 'tiles') m.defines = { TILES: '' };
  const uniforms = {
    uReveal: runtime.reveal, uCut0: runtime.cut0, uCut1: runtime.cut1, ...process,
    uCap: { value: outputColor(spec.capColor) }, uHatch: { value: spec.hatch }, uDir: { value: spec.hatchDirection ?? 1 },
    uRim: spec.kind === 'steel' ? { value: 0 } : runtime.rim, uRimCol: { value: new Color(ACCENT) },
    uKind: { value: KIND[spec.kind] }, uRout: { value: spec.rout ?? 0 },
  };
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = VERT_HEAD + s.vertexShader
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN)
      .replace('#include <project_vertex>', VERT_PROJECT);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', FRAG_DISCARD)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vShade;')
      .replace('#include <roughnessmap_fragment>', FRAG_ROUGHNESS)
      .replace('#include <emissivemap_fragment>', FRAG_EMISSIVE)
      .replace('#include <dithering_fragment>', FRAG_FINAL);
  };
  return m;
}

// ---- shader snippets (GLSL). #include lines must stay on a line of their own. ----

const VERT_HEAD = /* glsl */ `
varying float vWX, vAx, vTop, vShade;
varying vec3 vLoc, vC;
uniform float uTiles, uKind;
#ifdef TILES
// per vertex: the tile's centre and build order, and the tile's normal and shade (see createTileMesh)
attribute vec4 aTile, aUp;
#endif
`;
// which way the tile face points: 1 = running face
const VERT_NORMAL = /* glsl */ `#include <beginnormal_vertex>
vTop = 1.0; vShade = 1.0;
#ifdef TILES
vTop = dot(objectNormal, aUp.xyz); vShade = aUp.w;
#endif
`;
// tiles drop in, in order, during the build sequence: each shrinks to its centre and lifts off along its normal
const VERT_BEGIN = /* glsl */ `#include <begin_vertex>
#ifdef TILES
{ float k = smoothstep(aTile.w * 0.8, aTile.w * 0.8 + 0.2, uTiles);
  transformed = aTile.xyz + (transformed - aTile.xyz) * max(k, 0.0001) + aUp.xyz * (1.0 - k) * 0.35; }
#endif
`;
const VERT_PROJECT = /* glsl */ `#include <project_vertex>
{ vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  #endif
  vLoc = wp.xyz; vAx = wp.y; vWX = (modelMatrix * wp).x;
  vC = vec3(0.0);
  #ifdef TILES
  vC = (modelMatrix * vec4(aTile.xyz, 1.0)).xyz;
  #endif
}
`;
const FRAG_HEAD = /* glsl */ `
varying float vWX, vAx, vTop, vShade;
varying vec3 vLoc, vC;
uniform vec4 uCut0, uCut1;
uniform float uReveal, uHatch, uDir, uRim, uKind, uFill, uGrind, uGroove, uRout;
uniform vec3 uCap, uRimCol;
`;
const FRAG_DISCARD = /* glsl */ `#include <clipping_planes_fragment>
if (vWX > uReveal) discard;
if (uKind == 2.0) {
  // tiles sit inside the matrix: from outside only the running face is ever seen,
  if (gl_FrontFacing && vTop < 0.5) discard;
  // and only tiles the section passes through show a cut face
  float d = min(abs(dot(uCut0.xyz, vC) + uCut0.w), abs(dot(uCut1.xyz, vC) + uCut1.w));
  if (!gl_FrontFacing && d > ${glsl(TILE_REACH)}) discard;
}
// fronts sweep along the part during the build sequence; once finished they move out of the way entirely
float fillF = uFill >= 1.0 ? 1e6 : mix(-1.05, 1.05, uFill), grindF = uGrind >= 1.0 ? 1e6 : mix(-1.05, 1.05, uGrind);
if (uKind == 1.0 && vAx > fillF) discard; // matrix not infiltrated yet
if (uKind == 1.0 && uGroove > 0.5 && abs(length(vLoc.xz) - uRout) < 0.0015) {
  float g = fract(atan(vLoc.z, vLoc.x) / 6.2831853 * ${glsl(GROOVES.count, 1)} + vAx * ${glsl(GROOVES.helix, 2)});
  if (g < ${glsl(GROOVES.width, 2)}) discard; // flush groove cut through the surface
}
`;
const FRAG_ROUGHNESS = /* glsl */ `#include <roughnessmap_fragment>
float unground = (uKind > 0.5 && vAx > grindF) ? 1.0 : 0.0;
roughnessFactor = mix(roughnessFactor, 0.72, unground);
`;
const FRAG_EMISSIVE = /* glsl */ `#include <emissivemap_fragment>
{ float f = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
  float rimK = uKind > 0.5 ? uRim : 0.0;
  totalEmissiveRadiance += rimK * uRimCol * (0.04 + 0.8 * f);
  // glowing infiltration front
  if (uKind == 1.0 && uFill < 1.0) totalEmissiveRadiance += uRimCol * 0.9 * smoothstep(0.08, 0.0, fillF - vAx); }
`;
const FRAG_FINAL = /* glsl */ `#include <dithering_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.75 + 0.06, uKind > 0.5 && vAx > grindF ? 1.0 : 0.0);
// the empty pocket reads dark before the matrix fills it
if (uKind == 0.0 && uFill < 1.0 && abs(length(vLoc.xz) - uRout) < 0.0015 && vAx > fillF) gl_FragColor.rgb *= 0.28;
if (!gl_FrontFacing) {
  // a back face seen through the cut: paint the section cap
  vec2 p = gl_FragCoord.xy;
  float h = uHatch > 0.0 ? step(0.78, fract((p.x + uDir * p.y) / uHatch)) : 0.0;
  float edge = smoothstep(0.02, 0.0, abs(vWX - uReveal));
  gl_FragColor = vec4(uCap + h * 0.06 + (uKind > 0.5 ? uRim * uRimCol * 0.15 : vec3(0.0)) + edge * uRimCol, 1.0);
}
`;

export const STEEL = { kind: 'steel', color: 0xb9bec5, metalness: 1, roughness: 0.3, capColor: 0x5d636a, hatch: 9 } as const;
export const MATRIX = { kind: 'matrix', color: 0x8e8a84, metalness: 0.9, roughness: 0.4, capColor: 0x6f6b66, hatch: 4, hatchDirection: -1, polygonOffset: 1 } as const;
export const TILES = { kind: 'tiles', color: 0x3a3d42, metalness: 0.75, roughness: 0.13, clearcoat: 0.5, capColor: 0x24272b, hatch: 0, envMapIntensity: 1.25 } as const;

/** Outlines that draw in ahead of the solids during the intro. */
export function createEdgeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uReveal: runtime.edgeReveal, uOp: runtime.edgeOpacity, uCol: { value: new Color(0xe6edf5) } },
    vertexShader: /* glsl */ `
#include <clipping_planes_pars_vertex>
varying float vWX;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWX = w.x;
  vec4 mvPosition = viewMatrix * w;
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: /* glsl */ `
#include <clipping_planes_pars_fragment>
uniform float uReveal, uOp;
uniform vec3 uCol;
varying float vWX;
void main() {
  #include <clipping_planes_fragment>
  float a = uOp * smoothstep(uReveal + 0.02, uReveal - 0.3, vWX) + 0.9 * smoothstep(0.1, 0.0, abs(vWX - uReveal));
  if (a < 0.004) discard;
  gl_FragColor = vec4(uCol, min(a, 1.0));
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, clipping: true, clippingPlanes: runtime.cutPlanes, clipIntersection: true,
  });
}

/** Every material the bearing uses. Made once and shared by all layouts; only geometry changes between layouts. */
export function createMaterials() {
  const grooveFloor = createSolidMaterial({ ...MATRIX, rout: 0 }, runtime.process);
  grooveFloor.color.set(0x5a5752);
  grooveFloor.side = FrontSide;
  return {
    maleSteel: createSolidMaterial({ ...STEEL, rout: D.malePocket }, runtime.process),
    maleMatrix: createSolidMaterial({ ...MATRIX, rout: D.maleOD }, runtime.process),
    maleTiles: createSolidMaterial(TILES, runtime.process),
    femaleSteel: createSolidMaterial(STEEL, FINISHED),
    femaleMatrix: createSolidMaterial(MATRIX, FINISHED),
    femaleTiles: createSolidMaterial(TILES, FINISHED),
    grooveFloor,
    edges: createEdgeMaterial(),
    grind: new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
  };
}
export type Materials = ReturnType<typeof createMaterials>;

/** Extra materials for the drilling motor. Same shader family, so section caps and reveals work the same way. */
export function createDrillMaterials() {
  return {
    housing: createSolidMaterial(STEEL),
    darkSteel: createSolidMaterial({ ...STEEL, color: 0x8d939b, roughness: 0.38, capColor: 0x4c5258 }),
    chrome: createSolidMaterial({ ...STEEL, color: 0xdfe4ea, roughness: 0.1, capColor: 0x6a7077, hatch: 6 }),
    liner: createSolidMaterial({ kind: 'steel', color: 0x24262a, metalness: 0.05, roughness: 0.62, capColor: 0x2b3844, hatch: 3, hatchDirection: -1 }),
    bitBody: createSolidMaterial({ kind: 'steel', color: 0x5d6168, metalness: 0.85, roughness: 0.42, capColor: 0x3d4046, hatch: 5 }),
    blade: createSolidMaterial({ kind: 'steel', color: 0x767b82, metalness: 0.9, roughness: 0.3, capColor: 0x464a50, hatch: 5 }),
    /** polycrystalline diamond cutters: dark, glassy, catch the accent */
    cutter: createSolidMaterial({ kind: 'matrix', color: 0x1d2024, metalness: 0.6, roughness: 0.08, clearcoat: 1, capColor: 0x15171a, hatch: 0, envMapIntensity: 1.6 }),
    matrix: createSolidMaterial(MATRIX),
    tiles: createSolidMaterial(TILES),
    edges: createEdgeMaterial(),
    glow: new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }),
  };
}
export type DrillMaterials = ReturnType<typeof createDrillMaterials>;
