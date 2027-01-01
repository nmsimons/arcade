/**
 * Draws a 3D world frame with WebGL 2 (docs/jumping-3d-renderer.md): flat art on its planes and solids through one
 * projection into one multisampled target with one depth buffer, lit by real lamps.
 *
 * Flat art comes from the recorder as the 2D renderer's does (webgl/glFrame.ts), and keeps that renderer's clips,
 * winding fills, hairlines and sprites; each pass is placed by its plane's own transform (world3d/space.ts) at that
 * plane's depth. Solids are meshes (world3d/meshes.ts) through the true perspective projection.
 *
 * All light is the side view's light (section 6.1): a lamp lights the point (x, y, z) exactly when today's light
 * field lights (x, y). Each lamp's field is drawn as today (lampShadowGeometry over today's casters: structure,
 * crates, balls, robots and the player) into a layer of a mask over the room's side view, and a fragment reads it at
 * its own x and y, so a shadow runs through the room's whole depth and its edges are today's. A surface turned in
 * the side view takes a lamp only on its side toward it; fronts and the wall take their share. On the wall the
 * mask's second channel holds the slim shadows of what stands proud of it (pipes, loose panels, boards). By day the
 * sun is one more such field, in layer 0: the roof lights' shafts less the parallel shadows along the sun's 25
 * degrees. Lamps combine by the brightest; the light is flat inside the cone with an edge no wider than two units.
 */
import type { Pass, Scene, TexturePaint } from '../webgl/scene.ts'
import { VERTEX_BYTES } from '../webgl/scene.ts'
import type { Light } from '../webgl/recorder.ts'
import type { ShadowBatch } from '../lightingGpuShadows.ts'
import { softwareRenderer } from '../webgl/glFrame.ts'
import { GlState } from '../webgl/glState.ts'
import { layerSkipped } from '../measureLayers.ts'
import { leftOutThrough } from './cull3d.ts'
import { CUT_Z, DEPTH_RANGE, FIGURE_SELF, LENS, MATTER_SELF, STRIP_DEPTH, THIN_SHADOW_REACH, WALL_Z } from './space.ts'
import { ROOF_MODULE, ROOF_ORIGIN, ROOF_SLOTS } from './fields3d.ts'
import { DAYLIGHT_DIRECTION } from '../daylight.ts'
import { ANDROID_LIGHT } from './androidLight.ts'
import { faceMask, type AndroidLighting } from './android3d.ts'
import { MESH_BYTES } from './meshes.ts'
import { MAX_LIGHT_SOURCES } from '../lightingDefinition.ts'
import type { Body } from './strips3d.ts'
import type { MeshRange } from './meshes.ts'

/**
 * The lamp slots of the ordinary programs: a view with at most this many light sources reaching it (lamps and
 * headlights; Spelunk shows 11 at once at its start) is lit by them. The mask holds only as many layers as the view
 * needs, in steps of four.
 */
export const MAX_LAMPS = 16
/**
 * Every source a valid level can light one view with: its authored lamps and a headlight on each of its robots. A view
 * with more than MAX_LAMPS is lit by a second set of the same programs with this many slots, made the first time one
 * is needed (or when a level that can need it is built, `prepareSources`), so ordinary views keep their programs.
 */
export const MAX_SOURCES = MAX_LIGHT_SOURCES
/** The colour of the room's ambient light at night, times the ambient level: cool, so the unlit wall reads blue-grey. */
export const NIGHT_AMBIENT = [.7, .87, .94] as const
/** How much of the night air's cool fronts and solids take (the wall takes all of it): enough to sit in the night, not so much that wood and earth turn slate. */
const SOLID_COOL = .35
/**
 * How much of their lamp share a solid's faces through the depth (tops and ends; loose things keep theirs) take at
 * night. A top faces a hanging lamp squarely, so at the solid share it read as a bright pale tab far lighter than the
 * lit wall beside it, beside a front at the cut that takes no lamp; at this it reads as the lamp on its material.
 */
const NIGHT_SOLID_SHARE = .4
/**
 * How much of the light a figure's contact shadow takes from a ball: a slim figure shades only part of a ball's round
 * face, so the patch under it is a step darker, not the ball's unlit tone (at full it read as a black notch).
 */
const THIN_SHADOW_ON_BALL = .5
// Store the half-depth of a ball's shadow in the top of the existing mask channel.
// MAX then keeps the deepest shadow. Reserve 1 for crates and leave a gap above
// figures (.5). Give most of the 8-bit precision to ordinary balls (radius 15–55).
const BALL_SHADOW = `
const float BALL_MASK_BASE = .68;
float shadowDepth(float depth) {
  // Linear for the first 52 units (80% of the range), then approach 1 gradually.
  return mix(BALL_MASK_BASE, 1., depth / (65. + max(0., depth - 52.)));
}
`
/** Today's air field's Night and Day levels (environmentLighting.ts), between which a region's light turns from cool to neutral. */
const REGION_DARK = .35, REGION_DAY = .95
/** The colour of lamplight on whatever it lands on: warm. */
export const LAMP_LIGHT = [1, .9, .76] as const
/**
 * The colour of a lamp's light on the back wall itself and the plates on it (its side-view wedge), which never falls
 * on figures: warmer, so a lit stretch of the cool wall reads as warm light rather than as paler teal. The art on
 * the wall (share 1) keeps the lamp's own colour, so pale lettering stays pale.
 */
export const WALL_LAMP_LIGHT = [1, .62, .34] as const
/** Lamplight on a ball: most of the way to white, so the pale teal ball reads as itself lit, not olive. */
export const BALL_LAMP_LIGHT = [1, .97, .93] as const
/** How far a night ball's light leans toward the eye from the lamp's side-view direction (its bands curve with it). */
const BALL_LEAN = 35 * Math.PI / 180
/** The colour of the light in the air on the wall (beam and glow), which never falls on figures: a deeper amber. */
export const AIR_LIGHT = [1, .75, .45] as const
const glslColor = (c: readonly number[]) => `vec3(${c.map(n => n.toFixed(3)).join(', ')})`
/** How much of a lamp a solid's faces take (structure, crates, shades); figures take all of it, the wall less. */
export const SOLID_SHARE = .5
/**
 * By day the room's shade is cool sky light, and the sun through the roof lights warm (section 6.3). At (.91, .93, .95)
 * with a .93 step the wall in shadow was .86 of its value where today's is .95, so pale terrain lost its edge against
 * it (chalk's front 6 L* from the wall where today's is 12). Lighter than this the warm shafts no longer read on it.
 */
export const DAY_SHADE = [.94, .955, .97] as const
export const DAY_SUN = [1, .985, .94] as const
/** By day, a surface in the sun's shadow: one step below the sky light, as a share of it. Today's step. */
export const DAY_STEP = .95
/** By day the cut's fronts keep the room's shade whatever the sun does: about the shadow's step under the sky light. */
export const DAY_CUT = [.91, .93, .95] as const
/**
 * How much more of the night's ambient light terrain's tops take than its other faces: they face up into the room.
 * Without it an unlit top stood 4 L* above its own front and 3 under the wall behind it, so the walking surface read
 * as neither, and under a lamp it matched the lit wall. With it a top is a step above the wall behind, lit or not,
 * and the front a step below: three values.
 */
const NIGHT_TOP = 1.4

/** How a plane's art takes light: `share` of a lamp, facing the viewer or taking light from any side, and the loose thing it is. */
export interface PlanePlan {
  /** World units on the plane to canvas pixels: scale and offset. */
  scale: number; e: number; f: number
  /** Where the plane is (for its light) and the depth it is tested at. */
  z: number; depthZ: number
  share: number; anySide: boolean; self: number
  /**
   * Glass: its art is tested against depth but leaves it, as a glass mesh is. For art that is soft or translucent over
   * much of what it covers (a field's glow, the water's tint, sparks and rings): writing depth over its whole quad, it
   * hid whatever was drawn after it and stood behind it there, as a robot pressed against a field vanished.
   */
  glass?: boolean
}
/**
 * One layer of the mask: today's field's shadows in the mask's canvas pixels (a quad over the mask first, then each
 * group's shadows and bodies), and after them the wall fittings' slim shadows, which fall only on the wall.
 */
/** A field's triangles, in world units from `origin`; its first two triangles cover all it may shade. */
export interface FieldPlan {
  vertices: Float32Array; origin: readonly [number, number]; batches: readonly ShadowBatch[]; fittings: { start: number; count: number }
  /**
   * Loose things' strips (the third channel), drawn each frame: they fall only on structure, across the band's depth.
   * `things`, on trial: the shadows they cast on each other (the fourth channel), which only loose things take.
   */
  strips?: { vertices: Float32Array; origin: readonly [number, number]; runs: readonly (StripRun & { near: number })[]; things: readonly (StripRun & { sphere?: Body['sphere'] })[] }
}
/** A run of triangles with the same shadow strength. */
export interface StripRun { start: number; count: number; opacity: number }
/** A lamp's cone: where it stands, its aim, half its spread, and how far it is faded in. */
export interface LampCone { x: number; y: number; aimX: number; aimY: number; halfAngle: number; fade: number }
export interface LampPlan3D extends FieldPlan, LampCone {}
/**
 * `glass`: translucent, tested against depth but leaving it, so what stands behind or in it still draws. `share`
 * and `wedge`: how much of a lamp it takes and whether in the wall's colour of lamplight, as wall paint does
 * (solids take half a lamp).
 */
export interface MeshPlan { buffer: 'structure' | 'loose'; range: MeshRange; depthAlways?: boolean; glass?: boolean; share?: number; wedge?: boolean
  /** Structure a loose thing can stand on or over, so takes their strips. */
  ground?: boolean
  /** A loose thing, so takes the others' shadows (on trial). */
  thing?: boolean
  android?: AndroidLighting }
export interface StaticRegion {
  revision: symbol
  width: number; height: number
  rect: readonly [number, number, number, number]
  tiles: (upload: (x: number, y: number, source: HTMLCanvasElement) => void) => void
}

export interface Frame3DPlan {
  passes: readonly Pass[]; textures: readonly TexturePaint[]; vertices: Uint8Array
  planes: readonly PlanePlan[]
  meshes: ReadonlyMap<string, MeshPlan>
  /** The loose solids. */
  loose: Float32Array
  /** The structure, when it changed (a new level): uploaded and kept. */
  structure?: Float32Array; structureRevision: number
  lamps: readonly LampPlan3D[]
  /**
   * Lamps whose light structure stops before the view (world3d/lampReach.ts): no mask holds them and no surface that
   * reads masks takes them, but matter in the air (dust, spray), lit in no shadow, still takes their cones. They follow
   * `lamps` in the lamp uniforms, MAX_LAMPS in all.
   */
  unmasked: readonly LampCone[]
  /** The side-view rectangle the masks cover (world units) and their size in pixels. */
  mask: { x: number; y: number; w: number; h: number; width: number; height: number; zoom: number }
  ambient: number; day: boolean; beam: number; lampAmbient: number
  /**
   * A room's static light or the moving crop for large or changing levels.
   * Both give the shader a rectangle in world units.
   */
  region?: StaticRegion | { source: HTMLCanvasElement; changed?: { x: number; y: number; w: number; h: number }; revision: number; rect: readonly [number, number, number, number] }
  room: readonly [number, number, number, number]
  /** The vanishing point (world), and each plane's rounding at the cut, the play plane and the wall (canvas pixels). */
  vanishing: { x: number; y: number }; rounding: { cut: readonly number[]; play: readonly number[]; wall: readonly number[] }
  /** The planes of the light in the air: the beam on the wall, the glow at the lamps. */
  air: { scale: number; e: number; f: number }; glow: { scale: number; e: number; f: number }
  /** By day, the sun's field (mask layer 0). */
  daylight?: FieldPlan
}
interface LampPrograms { flat: Program; cover: Program; mesh: Program; air: Program }
export interface FrameView3D { x: number; y: number; zoom: number; width: number; height: number }

const D = LENS.toFixed(1), NEAR = (LENS - DEPTH_RANGE).toFixed(1), FAR = (LENS + DEPTH_RANGE).toFixed(1)

const LIGHT = `
uniform vec4 lampA[LAMP_SLOTS];   // x, y, unused, fade
uniform vec4 lampB[LAMP_SLOTS];   // aim x, aim y, half angle, unused
uniform int lampCount;
uniform int lampTotal;              // with the unmasked lamps after lampCount, which only shadowless matter takes
uniform highp sampler2DArray masks, contacts;
uniform vec4 maskRect;              // world x, y, w, h
uniform vec4 regionRect;            // the air field's: world x, y, w, h
uniform vec4 room;
uniform float ambient, day, regionOn;
uniform highp sampler2D region;     // a level's lighting regions at night: today's air field, over the mask's rectangle
const vec2 SUN_DIR = vec2(${DAYLIGHT_DIRECTION.x.toFixed(5)}, ${DAYLIGHT_DIRECTION.y.toFixed(5)});
// Whether a surface is turned in the side view (a top, an underside, an end), so takes light only on its side toward
// it. Fronts, the wall, and what takes light from any side (N zero) are not.
bool turned(vec3 N) { return dot(N.xy, N.xy) > .25; }
// Whether the surface is structure a loose thing can stand on or over, so takes their strips (a mesh sets it), and how
// much its depth changes across a pixel, so the band's edges are smoothed over one.
float looseGround = 0.;
float looseDepthStep = 1.;
// How much of the night's ambient the surface takes: more on terrain's tops (a mesh sets it).
float groundTop = 1.;
// Whether the surface is a loose thing's, so takes the shadows loose things cast on each other (on trial), and which
// of them it reads: 0 crates, 1 balls, 2 figures.
float looseThing = 0.;
float thingKinds = 0.;
// The ball's band facing away from the light is already in shade.
float ballLight = 1.;
${BALL_SHADOW}
// Whether the surface is matter in the air (dust, spray): lit and shaded as the room is at it, but in no shadow, so
// dust crossing a floor's top does not take the shadow inside the solid.
float shadowless = 0.;
// Whether the surface being lit is a solid's face (a mesh) rather than art on a plane: set by the mesh shader.
float solidFace = 0.;
// The blue channel holds strip coverage. The contact texture holds distance toward the camera
// multiplied by that same coverage. Undo the weighting after MSAA and linear filtering so a
// partially covered crate edge fades in place instead of sliding back toward the play plane.
float stripShade(vec3 spot, float coverage, float z) {
  if (looseGround < .5 || coverage <= 0.) return 0.;
  float near = ${CUT_Z.toFixed(1)} * clamp(texture(contacts, spot).r / coverage, 0., 1.);
  float band = clamp((z - near) / looseDepthStep + .5, 0., 1.) * clamp((near + ${STRIP_DEPTH.toFixed(1)} - z) / looseDepthStep + .5, 0., 1.);
  return coverage * band;
}
// A figure's shadow on a thing is written at one half (thingShade), and so is the middle of the soft edge of any other
// thing's shadow there: taken for a figure's, that edge drew a thin dark line along a ball's or a crate's shadow on
// its neighbour. A figure's is one half all round the point as well; an edge is not.
vec4 maskAt(int i, vec3 P, vec3 N) {
  vec3 spot = vec3((P.xy + N.xy * .75 - maskRect.xy) / maskRect.zw, float(i));
  vec4 m = texture(masks, spot);
  m.b = stripShade(spot, m.b, P.z);
  if (looseThing > .5 && thingKinds != 2. && m.a > .4 && m.a <= .6) {
    vec2 texel = 1.25 / vec2(textureSize(masks, 0).xy);
    for (int k = 0; k < 4; k++) {
      vec2 o = k == 0 ? vec2(texel.x, 0.) : k == 1 ? vec2(-texel.x, 0.) : k == 2 ? vec2(0., texel.y) : vec2(0., -texel.y);
      if (abs(texture(masks, vec3(spot.xy + o, spot.z)).a - .5) > .12) m.a = 0.;
    }
  }
  return m;
}
// Only a ball reads the caster's round cross-section. Compare at the actual
// surface depth to cut a clean edge across its lighting bands. Crates and
// figures still see the full silhouette. A figure's short contact stays local.
float thingShade(float a, float z) {
  if (looseThing < .5 || a <= .4) return 0.;
  if (a > .6) {
    if (thingKinds != 1.) return smoothstep(.6, BALL_MASK_BASE, a);
    float edge = shadowDepth(abs(z));
    return ballLight * step(edge + .5 / 255., a); // half a mask value for rounding
  }
  if (thingKinds == 2.) return 0.;
  if (thingKinds == 1.) return ${THIN_SHADOW_ON_BALL.toFixed(2)};
  return clamp((${THIN_SHADOW_REACH.toFixed(1)} - abs(z)) / looseDepthStep + .5, 0., 1.);
}
float fieldLight(vec4 m, vec3 P) {
  if (shadowless > .5) return 1.;
  return (1. - m.r) * (P.z > ${(WALL_Z - .5).toFixed(1)} ? 1. - m.g : 1.) * (1. - m.b) * (1. - thingShade(m.a, P.z));
}
// The brightest lamp reaching P on a surface facing N: today's wedge in the side view, at P's own x and y.
// The dominant visible lamp also supplies the direction for satin shells.
vec2 actorLamp = vec2(0.);
float actorSun = 0.;
bool crateFace = false;
float lampLight(vec3 P, vec3 N) {
  float best = 0.;
  if (P.x < room.x || P.y < room.y || P.x > room.z || P.y > room.w) return 0.;
  // Matter in the air reads no mask (fieldLight), so takes the unmasked lamps' cones too.
  int count = shadowless > .5 ? lampTotal : lampCount;
  for (int i = 0; i < LAMP_SLOTS; i++) {
    if (i >= count) break;
    vec2 d = P.xy - lampA[i].xy;
    float incidence = -dot(N.xy, d);
    if (turned(N) && incidence <= 0.) continue;
    vec2 aim = lampB[i].xy;
    float halfAngle = lampB[i].z, t = dot(d, aim), r = abs(dot(d, vec2(-aim.y, aim.x))), len = length(d);
    float interior = t * sin(halfAngle) - r * cos(halfAngle);
    float angular = len < .00001 ? 0. : acos(clamp(t / len, -1., 1.)) / halfAngle;
    float cone = max(smoothstep(0., 1., interior / 2.), 1. - smoothstep(0., 1., (angular - .95) / .05));
    // Fade each lamp in from grazing incidence before choosing the strongest one.
    if (crateFace) cone *= smoothstep(0., 1., incidence / max(len, .0001));
    if (cone <= 0. || lampA[i].w * cone <= best) continue;
    float arriving = cone * fieldLight(maskAt(i, P, N), P) * lampA[i].w;
    if (arriving > best) { best = arriving; actorLamp = -d / max(len, .001) * arriving; }
  }
  return best;
}
// The strongest lamp reaching P from any side, and the direction to it in the side view (a ball's bands follow it).
// \`soft\` is the ball's radius: a lamp's edge takes hold of the ball over its whole width as it rolls in, from first
// touch to wholly inside, so its bands turn and its highlight comes up by degrees rather than at once as its centre
// crosses the edge.
float strongestLamp(vec3 P, float soft, out vec2 toward) {
  float best = 0.;
  toward = vec2(0.);
  if (P.x < room.x || P.y < room.y || P.x > room.z || P.y > room.w) return 0.;
  for (int i = 0; i < LAMP_SLOTS; i++) {
    if (i >= lampCount) break;
    vec2 d = P.xy - lampA[i].xy, aim = lampB[i].xy;
    float halfAngle = lampB[i].z, t = dot(d, aim), r = abs(dot(d, vec2(-aim.y, aim.x))), len = length(d);
    float interior = t * sin(halfAngle) - r * cos(halfAngle);
    float angular = len < .00001 ? 0. : acos(clamp(t / len, -1., 1.)) / halfAngle;
    // The ball's width, but no wider than the wedge is where the ball stands: near the lamp a ball on its axis is in it whole.
    float reach = max(min(soft, t * sin(halfAngle)), 1.);
    float cone = max(smoothstep(0., 1., (interior + reach) / (2. * reach)), halfAngle > 1.45 ? 1. - smoothstep(0., 1., (angular - .95) / .05) : 0.);
    if (cone <= 0. || lampA[i].w * cone <= best) continue;
    float lit = cone * fieldLight(maskAt(i, P, vec3(0.)), P) * lampA[i].w;
    if (lit > best) { best = lit; toward = -d / max(len, .0001); }
  }
  return best;
}
// By day, today's sun lights the whole room from the side view's 25 degrees, as through a glazed roof: a surface it
// reaches is at its full value in the cool sky light, one in its shadow a step down; inside a roof light's shaft the
// sun it reaches is warm. \`sun\` is how much warm sun.
const vec3 DAY_SHADE = ${glslColor(DAY_SHADE)}, DAY_SUN = ${glslColor(DAY_SUN)}, DAY_CUT = ${glslColor(DAY_CUT)};
const float DAY_STEP = ${DAY_STEP.toFixed(3)};
// The roof lights: slots across the ceiling every ROOF_MODULE along the building, each throwing a leaning shaft down
// along the sun. A point is in one when the line back up the sun from it meets the room's top (y 0) inside a slot.
float shaft(vec3 P) {
  if (P.y < 0.) return 0.;
  float x = P.x - P.y * SUN_DIR.x / SUN_DIR.y - ${ROOF_ORIGIN.toFixed(1)}, edge = max(fwidth(x), .0001), inside = 0.;
  ${ROOF_SLOTS.map(slot => `{ float u = mod(x - ${slot.at.toFixed(1)}, ${ROOF_MODULE.toFixed(1)}); inside = max(inside, clamp(min(u, ${slot.width.toFixed(1)} - u) / edge + .5, 0., 1.)); }`).join(' ')}
  return inside;
}
vec3 daylightAt(vec3 P, vec3 N, out float sun) {
  // The sun's field is the layer after the lamps'.
  vec4 m = maskAt(lampCount, P, N);
  float lit = fieldLight(m, P);
  sun = lit * shaft(P); actorSun = lit;
  return mix(DAY_SHADE * mix(DAY_STEP, 1., lit), DAY_SUN, sun);
}
// At night the room's ambient light is cool and the lamps are warm; the art's own colours are untouched. Day is neutral.
const vec3 NIGHT_AMBIENT = ${glslColor(NIGHT_AMBIENT)}, BALL_LAMP_TINT = ${glslColor(BALL_LAMP_LIGHT)};
const vec3 LAMP_TINT = ${glslColor(LAMP_LIGHT)}, WALL_LAMP_TINT = ${glslColor(WALL_LAMP_LIGHT)};
// The lamp's colour on what is being shaded: its own warm light, eased on balls so their colour survives.
vec3 lampTint = LAMP_TINT;
vec3 exposureAt(vec3 P, vec3 N, float share, float self, float wedge) {
  // The section's cut (share 0) takes neither lamps nor the sun: its fronts stay in the room's shade.
  float sun;
  // A lamp by day lights as a roof light's shaft does: what it reaches takes the warm sun's full value.
  if (day > .5) return share < .01 ? DAY_CUT : mix(daylightAt(P, N, sun), DAY_SUN, min(lampLight(P, N), 1.));
  // A level with lighting regions takes its ambient from today's air field: Night regions at its dark level, cool; Day
  // regions and the daylight through their openings at its day level, neutral, as by day.
  float a = ambient, dayness = 0.;
  if (regionOn > .5) {
    // A face reads the air a few units off it: the field is coarser than the screen, and a texel straddling rock and
    // air striped the rock's sloping tops.
    // A solid's face reads it a few units inside the solid, as its front at the cut does: today's terrain keeps the rock's
    // own dark in a Day region, and a top reading the hall's air above it read as a pale shelf on a dark floor.
    float f = texture(region, (P.xy + N.xy * (solidFace > .5 ? -4. : 4.) - regionRect.xy) / regionRect.zw).r;
    a = max(ambient, f); dayness = clamp((f - ${REGION_DARK.toFixed(2)}) / ${(REGION_DAY - REGION_DARK).toFixed(2)}, 0., 1.);
  }
  // The cool of the night air in full on the wall and art in the room, more gently on the cut's fronts and solids' faces, so a brown stays brown
  // beside stone, as today's keeps it.
  vec3 cool = share > .01 && solidFace < .5 ? NIGHT_AMBIENT : mix(vec3(dot(NIGHT_AMBIENT, vec3(.2126, .7152, .0722))), NIGHT_AMBIENT, ${SOLID_COOL.toFixed(2)});
  return mix(a * cool * groundTop, vec3(a), dayness) + (1. - a) * share * lampLight(P, N) * (wedge > .5 && share < .99 ? WALL_LAMP_TINT : lampTint);
}`

const FLAT_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
layout(location = 1) in vec3 aa;
layout(location = 2) in vec4 color;
uniform vec2 size;
uniform vec3 plane;        // scale, offset x, offset y
uniform float planeDepth;
out vec2 world;
out vec3 edge;
out vec4 tint;
void main() {
  world = position; edge = aa; tint = vec4(color.rgb * color.a, color.a);
  vec2 device = position * plane.x + plane.yz;
  gl_Position = vec4(device / size * vec2(2., -2.) + vec2(-1., 1.), planeDepth, 1.);
}`

const FLAT_EXPOSURE = `
uniform vec3 light;        // floor, receives light, exposure applies
uniform vec4 surface;      // z, share, any side, self
${LIGHT}
vec3 expose(vec3 rgb, vec2 world) {
  if (light.z < .5) return rgb;
  // A figure's plane (the player's, the robots') is a loose thing's.
  looseThing = abs(surface.w - ${FIGURE_SELF.toFixed(1)}) < .5 ? 1. : 0.;
  thingKinds = 2.;
  shadowless = abs(surface.w - (${MATTER_SELF.toFixed(1)})) < .5 ? 1. : 0.;
  vec3 e = exposureAt(vec3(world, surface.x), surface.z > .5 ? vec3(0.) : vec3(0., 0., -1.), surface.y, surface.w, surface.x >= ${(WALL_Z - 5).toFixed(1)} ? 1. : 0.);
  return rgb * max(e, vec3(light.x));
}`

const FLAT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 world;
in vec3 edge;
in vec4 tint;
uniform vec3 plane;
uniform int paint;         // 0 vertex colour, 1 texture, 2 coverage only
uniform sampler2D image;
uniform mat3 placement;
out vec4 color;
${FLAT_EXPOSURE}
void main() {
  float coverage = 1.;
  if (edge.x > .5) {
    float d = edge.y * plane.x, h = edge.z * plane.x;
    coverage = clamp(min(d + .5, h) - max(d - .5, -h), 0., 1.);
  }
  if (paint == 2) { color = vec4(coverage); return; }
  vec4 base = paint == 1 ? texture(image, (placement * vec3(world, 1.)).xy) * tint.a : tint;
  color = vec4(expose(base.rgb, world), base.a) * coverage;
}`

const COVER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 world;
uniform sampler2D coverage;
uniform vec4 tone;
out vec4 color;
${FLAT_EXPOSURE}
void main() { color = vec4(expose(tone.rgb, world), tone.a) * texelFetch(coverage, ivec2(gl_FragCoord.xy), 0).r; }`

const PROJECT = `
uniform vec2 vanishing, view, size;
uniform float zoom;
uniform vec2 roundCut, roundPlay, roundWall;
vec4 project(vec3 p) {
  float s = ${D} / (${D} + p.z);
  vec2 device = (vanishing + (p.xy - vanishing) * s - view) * zoom;
  device += p.z < 0. ? mix(roundPlay, roundCut, clamp(p.z / ${CUT_Z.toFixed(1)}, 0., 1.)) : mix(roundPlay, roundWall, clamp(p.z / ${WALL_Z.toFixed(1)}, 0., 1.));
  vec2 ndc = device / size * vec2(2., -2.) + vec2(-1., 1.);
  float w = 1. / s, distance = ${D} + p.z;
  float depth = (${FAR} + ${NEAR}) / (${FAR} - ${NEAR}) - 2. * ${FAR} * ${NEAR} / ((${FAR} - ${NEAR}) * distance);
  return vec4(ndc * w, depth * w, w);
}`

const MESH_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 color;
layout(location = 3) in vec2 extra;
layout(location = 4) in float ballMark;
${PROJECT}
out vec3 world;
out vec3 facing;
out vec4 tint;
out vec2 thing;
flat out float ball;
flat out vec3 ballCentre;
void main() {
  world = position; facing = normal; tint = color; thing = extra; ball = ballMark;
  // A ball's corners lie on it, their normals exact, its radius in extra.y: its centre, the same at every corner.
  ballCentre = position - normal * extra.y;
  gl_Position = project(position);
}`
const MESH_FRAGMENT = `#version 300 es
precision highp float;
in vec3 world;
in vec3 facing;
in vec4 tint;
in vec2 thing;
flat in float ball;
flat in vec3 ballCentre;
out vec4 color;
uniform float meshShare, meshWedge, meshGround, meshThing;
uniform vec2 meshFade;
${LIGHT}
${ANDROID_LIGHT}
// A ball: a few flat bands of value by the real light, and today's mark (a dark dot, and on a heavy ball two pale
// ones either side) turning with the roll.
void ballShadows(float incidence) {
  looseThing = meshThing;
  thingKinds = 1.;
  ballLight = incidence < -.17 ? 0. : (day > .5 ? 1. : .38);
}
vec3 ballColor(vec3 n) {
  bool heavy = ball > 500.;
  float roll = mod(ball, 100.);
  vec3 base = tint.rgb, e;
  if (day > .5) {
    float k = -dot(n.xy, SUN_DIR), sun;
    ballShadows(k);
    e = daylightAt(world, vec3(0.), sun);
    if (k < -.17) { e = min(e, DAY_SHADE) * .86; sun = 0.; }
    if (sun > .5 && k > .75) base = mix(base, vec3(1., .97, .9), .14);
  } else {
    // By night the same ball under its strongest lamp: the light reaching it on the bands toward the lamp, one band
    // darker (0.86) on the side turned from it, and the warm highlight where the lamp meets it squarely. Unlit, the
    // bands follow the sun's direction in the cool ambient, so it keeps its form.
    // Keep a single direction for the bands. Ignore other props at the centre
    // so a shadow crossing it never switches the lighting of the whole ball.
    looseThing = 0.;
    vec3 centre = ballCentre;
    vec2 toward;
    float lamp = strongestLamp(centre, max(thing.y, 1.), toward);
    // Out of every lamp the bands follow the sun's direction; they turn to the lamp as it takes hold of the ball.
    toward = normalize(mix(-SUN_DIR, toward, smoothstep(0., .5, lamp)));
    // The light comes from the lamp's side-view direction, leaning toward the eye, so the band edges curve round the
    // ball as the day ball's do rather than cutting it in straight chords.
    float k = dot(n, normalize(vec3(toward * ${Math.cos(BALL_LEAN).toFixed(4)}, -${Math.sin(BALL_LEAN).toFixed(4)})));
    ballShadows(k);
    lampTint = BALL_LAMP_TINT;
    e = exposureAt(world, vec3(0.), meshShare, thing.x, 0.);
    lampTint = LAMP_TINT;
    if (k < -.17) e *= .86;
    // The warm highlight comes up with the lamp's hold on the ball: switched on at one half, a pushed ball went from
    // two bands to three at once (the owner: "it switches between the two band and three band shading in an abrupt
    // way. It should fade between them").
    if (k > .75) base = mix(base, vec3(1., .97, .9), .14 * smoothstep(.15, .85, lamp));
  }
  if (n.z < 0.) {
    vec2 dot1 = vec2(cos(roll), sin(roll)) * .52;
    if (distance(n.xy, dot1) < .12) base = heavy ? ${glslColor([0x4d / 255, 0x5b / 255, 0x62 / 255])} : ${glslColor([0x66 / 255, 0x7b / 255, 0x72 / 255])};
    if (heavy) for (int s = -1; s <= 1; s += 2) {
      float a = roll + float(s) * .65;
      if (distance(n.xy, vec2(cos(a), sin(a)) * .52) < .065) base = ${glslColor([0xb6 / 255, 0xc1 / 255, 0xc5 / 255])};
    }
  }
  return base * e;
}
void shadeMesh() {
  // Matter in the air built as a solid (splash3d.ts) is lit as matter on a plane is: in no shadow, and not a solid's face.
  shadowless = abs(thing.x - (${MATTER_SELF.toFixed(1)})) < .5 ? 1. : 0.;
  // The figure mask is a swept body box. On a moving arm or gun it can
  // black out the very part that cast it. Receive crate and ball shadows
  // here, leaving the actual pose to shade itself in bodyShading.
  thingKinds = abs(thing.x - ${FIGURE_SELF.toFixed(1)}) < .5 ? 2. : 0.;
  looseThing = meshThing; solidFace = meshWedge > .5 || shadowless > .5 ? 0. : 1.;
  looseDepthStep = max(fwidth(world.z), .0001);
  if (ball == -50.) { color = vec4(equipmentShading(), 1.); return; }
  if (ball <= -100.) { color = vec4(bodyShading(int(-ball - 99.5)), 1.); return; }
  if (ball > 50.) { color = vec4(ballColor(normalize(facing)), 1.); return; }
  // Solids take half a lamp (meshShare): at full share a lit top reached its material's day value and read as a pale
  // slab. Wall paint off the wall (a loose panel's face) takes the wall's share and wedge.
  // Balls and androids have their own shading above. Sleeves and shovebots share the figure identity.
  crateFace = meshThing > .5 && thingKinds == 0. && turned(facing);
  // Structure takes the strips (fieldLight), their band's edges smoothed over a pixel.
  looseGround = meshGround;
  // A top as the palette counts one (faceValue): a slope mostly facing up is a top too.
  groundTop = meshGround > .5 && facing.y < -.2 ? ${NIGHT_TOP.toFixed(2)} : 1.;
  float share = meshShare * (day < .5 && solidFace > .5 && meshThing < .5 ? ${NIGHT_SOLID_SHARE.toFixed(2)} : 1.);
  // Matter takes the light from any side, as matter on a plane does (its plane is any side's): its form is in its
  // colours (splash3d.ts). Lit by its faces' normals, the half of a splash turned from a lamp went dark at night.
  vec3 e = exposureAt(world, shadowless > .5 ? vec3(0.) : facing, share, thing.x, meshWedge);
  color = vec4(tint.rgb * max(e, vec3(thing.y)) * tint.a, tint.a);
}
void main() {
  shadeMesh();
  color *= vec4(meshFade.xxx, meshFade.y);
}`

// Shadow masks. A field's vertices are world units from its own origin, placed in the mask's pixels by `place`
// (offset to the mask's corner, then its zoom), so a lamp's field can be kept while the camera moves.
// Mask pixels to clip space with no flip: the mask's first row is the top of its rectangle, as it is read.
const DEVICE_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
uniform vec2 size;
uniform vec3 place;
void main() { gl_Position = vec4((position + place.xy) * place.z / size * 2. - 1., 0., 1.); }`
const MASK_FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 ink;
uniform float contact;
uniform vec3 place;
uniform vec3 source; // lamp position relative to mask origin, or parallel sun direction (z = 0)
${BALL_SHADOW}
layout(location = 0) out vec4 color;
layout(location = 1) out float depthWeight;
void main() {
  color = ink;
  depthWeight = contact;
  // For a ball the alpha-only pass supplies centre and radius in ink.xyz.
  // The distance from the light ray to the centre gives the half-chord
  // through the sphere along z. Compute it once here for all receivers.
  if (ink.a < 0.) {
    vec2 p = gl_FragCoord.xy / place.z;
    vec2 ray = source.z == 0. ? source.xy : normalize(p - source.xy);
    float d = dot(ink.xy - p, vec2(-ray.y, ray.x));
    color.a = shadowDepth(sqrt(max(ink.z * ink.z - d * d, 0.)));
  }
}`

// The light in the air: the beam under each lamp and the glow at it, as today's 2D field shapes them, placed on the
// lamps' plane and kept out of structure's shadows.
const QUAD_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }`
const AIR_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec3 air;          // the wall plane, where the wedge lies: scale, offset x, offset y
uniform vec3 bulbs;        // the lamps' plane, where the glow is centred
uniform vec4 lampA[LAMP_SLOTS];
uniform vec4 lampB[LAMP_SLOTS];
uniform int lampCount;
uniform highp sampler2DArray masks;
uniform vec4 maskRect, room;
uniform float beam, ambient;
uniform int mode;          // 0 the beam, 1 the glow
uniform float day;
out vec4 color;
void main() {
  vec2 device = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 p = (device - air.yz) / air.x, q = (device - bulbs.yz) / bulbs.x;
  vec3 haze = ${glslColor(AIR_LIGHT)};
  float inRoom = p.x >= room.x && p.y >= room.y && p.x <= room.z && p.y <= room.w ? 1. : 0.;
  float best = 0.;
  vec4 glow = vec4(0.);
  for (int i = 0; i < LAMP_SLOTS; i++) {
    if (i >= lampCount) break;
    vec2 offset = p - lampA[i].xy, aim = lampB[i].xy;
    vec2 local = vec2(dot(offset, aim), dot(offset, vec2(-aim.y, aim.x)));
    float halfAngle = lampB[i].z;
    float interior = local.x * sin(halfAngle) - abs(local.y) * cos(halfAngle);
    float angular = length(local) < .00001 ? 0. : abs(atan(local.y, local.x)) / halfAngle;
    float cone = max(smoothstep(0., 1., interior / 2.), 1. - smoothstep(0., 1., (angular - .95) / .05));
    float transmission = (1. - texture(masks, vec3((p - maskRect.xy) / maskRect.zw, float(i))).r) * inRoom;
    if (mode == 0) best = max(best, cone * transmission * lampA[i].w);
    else {
      // Round the bulb, inside the wedge on the wall: one edge, the wall's.
      float t = clamp((length(q - lampA[i].xy) - 6.) / 50., 0., 1.);
      float radial = t < .4 ? 1. - 1.5 * t : .4 * (1. - t) / .6;
      float edge = clamp(interior * air.x + .5, 0., 1.);
      // Twice today's glow: against the darker night wall today's halo all but vanished.
      // By day, today's night strength: on the pale day wall it shows the bulb lit without a halo.
      float strength = (day > .5 ? .18 : ${(2 * .18).toFixed(2)} * (1. - (ambient - .35) / .65)) * lampA[i].w;
      float alpha = strength * radial * edge * transmission;
      glow = vec4(haze * alpha, alpha) + glow * (1. - alpha);
    }
  }
  // The beam is the lamps' light above ambient, as today's renderer adds it.
  color = mode == 0 ? vec4(haze * best * (1. - ambient) * beam, 0.) : glow;
}`

interface Program { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> }
interface Target {
  width: number; height: number
  fbo: WebGLFramebuffer; color: WebGLRenderbuffer; depthStencil: WebGLRenderbuffer
  coverageFbo: WebGLFramebuffer; coverage: WebGLTexture
}
interface MaskTarget {
  width: number; height: number; layers: number
  fbo: WebGLFramebuffer; color: WebGLRenderbuffer; stencil: WebGLRenderbuffer
  contact: WebGLRenderbuffer; contacts: WebGLTexture
  array: WebGLTexture; resolve: WebGLFramebuffer
}

const LIGHT_UNIFORMS = ['lampA', 'lampB', 'lampCount', 'lampTotal', 'masks', 'contacts', 'maskRect', 'room', 'ambient', 'day', 'region', 'regionOn', 'regionRect']

export class Gl3D {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private gl: WebGL2RenderingContext
  /** The fixed-function state as last set: each draw sets what it needs, and only what changed is sent. */
  private st: GlState
  private flat: Program
  private cover: Program
  private mesh: Program
  private maskProgram: Program
  private airProgram: Program
  /** The programs that light with lamps, by their lamp slots (MAX_LAMPS, MAX_SOURCES); null for a set that could not be made. */
  private programSets = new Map<number, LampPrograms | null>()
  /** The lamp slots of the programs this frame draws with. */
  private slots = MAX_LAMPS
  private target?: Target
  private maskTarget?: MaskTarget
  private stream: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private pairs: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private quad: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private structure: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject; revision: number }
  private looseMesh: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private uploads = new Map<Scene, { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }>()
  /** Each lamp's and the sun's shadow geometry, kept on the GPU while the frame keeps it (frame3d.ts rebuilds it only when it must). */
  private fieldBuffers = new Map<Float32Array, { buffer: WebGLBuffer; vao: WebGLVertexArrayObject; used: number }>()
  private textures = new Map<object, { texture: WebGLTexture; used: number; repeat: boolean; smooth: boolean }>()
  private frame = 0
  readonly maxTextureSize: number
  private samples: number
  private current = { program: null as WebGLProgram | null, paint: -1, texture: null as WebGLTexture | null, placement: null as TexturePaint | null, light: '', plane: -2 }
  private plan!: Frame3DPlan
  private view!: FrameView3D
  private readonly listening = new AbortController()
  lost = false

  static create(canvas: HTMLCanvasElement | OffscreenCanvas, allowSoftware = false): Gl3D | null {
    try { return new Gl3D(canvas, allowSoftware) } catch (error) { console.warn('3D renderer unavailable:', error); return null }
  }

  private constructor(canvas: HTMLCanvasElement | OffscreenCanvas, allowSoftware: boolean) {
    this.canvas = canvas
    // The canvas's context is the 2D WebGL renderer's own when it made one first: the same attributes, shared.
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !allowSoftware }) as WebGL2RenderingContext | null
    if (!gl || gl.isContextLost()) throw new Error('WebGL 2 is unavailable.')
    if (!allowSoftware && softwareRenderer(gl)) throw new Error('WebGL 2 runs in software.')
    this.gl = gl; this.st = new GlState(gl)
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    this.samples = layerSkipped('3d-msaa') ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
    const ordinary = this.lampPrograms(MAX_LAMPS)
    this.programSets.set(MAX_LAMPS, ordinary)
    this.flat = ordinary.flat; this.cover = ordinary.cover; this.mesh = ordinary.mesh; this.airProgram = ordinary.air
    this.maskProgram = this.program(DEVICE_VERTEX, MASK_FRAGMENT, ['size', 'place', 'ink', 'contact', 'source'])
    this.stream = this.flatArray()
    this.pairs = this.pairArray()
    this.quad = this.pairArray()
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW)
    this.structure = { ...this.meshArray(), revision: -1 }
    this.looseMesh = this.meshArray()
    gl.bindVertexArray(null)
    // Prevent the default so the browser restores the context; the owner (frame3d.ts) then builds a new Gl3D on it.
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault(); this.lost = true
      this.uploads.clear(); this.textures.clear(); this.fieldBuffers.clear(); this.target = undefined; this.maskTarget = undefined; this.region = undefined
    }, { signal: this.listening.signal })
  }

  /** The programs that light with lamps, with `slots` lamp slots (the shaders' LAMP_SLOTS). */
  private lampPrograms(slots: number): LampPrograms {
    const planeUniforms = ['size', 'plane', 'planeDepth', 'light', 'surface', ...LIGHT_UNIFORMS]
    return {
      flat: this.program(FLAT_VERTEX, FLAT_FRAGMENT, [...planeUniforms, 'paint', 'image', 'placement'], slots),
      cover: this.program(FLAT_VERTEX, COVER_FRAGMENT, [...planeUniforms, 'coverage', 'tone'], slots),
      mesh: this.program(MESH_VERTEX, MESH_FRAGMENT, ['vanishing', 'view', 'size', 'zoom', 'roundCut', 'roundPlay', 'roundWall', 'meshShare', 'meshWedge', 'meshGround', 'meshThing', 'meshFade',
        'markings', 'bones', 'helmetPos', 'helmetBasis', 'bodySpine', 'bodyFace', 'bodyMark', ...LIGHT_UNIFORMS], slots),
      air: this.program(QUAD_VERTEX, AIR_FRAGMENT, ['size', 'air', 'bulbs', 'lampA', 'lampB', 'lampCount', 'masks', 'maskRect', 'room', 'beam', 'ambient', 'mode', 'day'], slots),
    }
  }
  /** The set with `slots` lamp slots, made the first time it is asked for; null if this GPU cannot make it (too many uniforms, say). */
  private programSet(slots: number) {
    let set = this.programSets.get(slots)
    if (set === undefined) {
      try { set = this.lampPrograms(slots) } catch (error) {
        set = null
        console.warn(`3D renderer: the programs for ${slots} light sources could not be made; a view is lit by ${MAX_LAMPS} at most.`, error)
      }
      this.programSets.set(slots, set)
    }
    return set
  }
  /** How many light sources a view can be lit by, when `needed` reach it: every one a valid level has, if this GPU allows. */
  lampSlots(needed: number) {
    return needed <= MAX_LAMPS || !this.programSet(MAX_SOURCES) ? MAX_LAMPS : MAX_SOURCES
  }
  /** Make the programs for more than MAX_LAMPS sources now (a level that can need them is starting), not mid-play. */
  prepareSources() { this.programSet(MAX_SOURCES) }

  private program(vertexSource: string, fragmentSource: string, names: string[], slots = MAX_LAMPS): Program {
    const gl = this.gl
    // The lamp arrays' size, for the shaders that light with lamps.
    const define = (source: string) => source.includes('LAMP_SLOTS') ? source.replace('#version 300 es\n', `#version 300 es\n#define LAMP_SLOTS ${slots}\n`) : source
    vertexSource = define(vertexSource); fragmentSource = define(fragmentSource)
    const shader = (kind: number, source: string) => {
      const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      return s
    }
    const program = gl.createProgram()!
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link')
    return { program, uniforms: Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)])) }
  }

  /** A buffer of x, y pairs and its vertex array. */
  private pairArray() {
    const gl = this.gl, stream = { buffer: gl.createBuffer()!, vao: gl.createVertexArray()! }
    gl.bindVertexArray(stream.vao); gl.bindBuffer(gl.ARRAY_BUFFER, stream.buffer)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0)
    return stream
  }
  /** A field's shadow geometry on the GPU, uploaded the first frame it is drawn. */
  private fieldArray(vertices: Float32Array) {
    let kept = this.fieldBuffers.get(vertices)
    if (!kept) {
      kept = { ...this.pairArray(), used: this.frame }
      this.gl.bufferData(this.gl.ARRAY_BUFFER, vertices, this.gl.STATIC_DRAW)
      this.fieldBuffers.set(vertices, kept)
    }
    kept.used = this.frame
    return kept
  }
  /** Free fields the frame has let go (a lamp out of view, or rebuilt). */
  private sweepFields(all = false) {
    for (const [vertices, kept] of this.fieldBuffers) if (all || kept.used < this.frame) {
      this.gl.deleteBuffer(kept.buffer); this.gl.deleteVertexArray(kept.vao); this.fieldBuffers.delete(vertices)
    }
  }

  private flatArray(data: ArrayBuffer | null = null) {
    const gl = this.gl, buffer = gl.createBuffer()!, vao = gl.createVertexArray()!
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, VERTEX_BYTES, 0)
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_BYTES, 8)
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 20)
    gl.bindVertexArray(null)
    return { buffer, vao }
  }
  private meshArray() {
    const gl = this.gl, buffer = gl.createBuffer()!, vao = gl.createVertexArray()!
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, MESH_BYTES, 0)
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, MESH_BYTES, 12)
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, MESH_BYTES, 24)
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, MESH_BYTES, 28)
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, MESH_BYTES, 36)
    gl.bindVertexArray(null)
    return { buffer, vao }
  }

  /** GPU memory held for targets, in bytes. */
  get targetBytes() {
    const t = this.target, m = this.maskTarget
    return (t ? t.width * t.height * (this.samples * 8 + 1) : 0) + (m ? m.width * m.height * (Math.max(1, this.samples) * 6 + m.layers * 5) : 0)
  }

  /** A framebuffer with `attach`'s attachments; one the GPU cannot complete is deleted, and throws. */
  private framebuffer(attach: () => void) {
    const gl = this.gl, fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); attach()
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fbo)
      throw new Error('3D frame target is incomplete.')
    }
    return fbo
  }
  /** Run `make`, which creates GPU objects into `made`; if it throws, delete what it made before passing the error on. */
  private allocating<T>(made: (WebGLFramebuffer | WebGLRenderbuffer | WebGLTexture | null)[], make: () => T): T {
    try { return make() } catch (error) {
      const gl = this.gl
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
      for (const object of made) {
        if (object instanceof WebGLFramebuffer) gl.deleteFramebuffer(object)
        else if (object instanceof WebGLRenderbuffer) gl.deleteRenderbuffer(object)
        else if (object) gl.deleteTexture(object)
      }
      throw error
    }
  }
  private storage(format: number, w: number, h: number, samples = this.samples) {
    const gl = this.gl, r = gl.createRenderbuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, r)
    if (samples > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
    else gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h)
    return r
  }

  private resize(width: number, height: number): Target {
    const gl = this.gl, t = this.target
    if (t?.width === width && t.height === height) return t
    this.releaseTarget()
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height }
    const made: (WebGLFramebuffer | WebGLRenderbuffer | WebGLTexture)[] = []
    this.target = this.allocating(made, () => {
      const color = this.storage(gl.RGBA8, width, height), depthStencil = this.storage(gl.DEPTH24_STENCIL8, width, height)
      made.push(color, depthStencil)
      const fbo = this.framebuffer(() => {
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depthStencil)
      })
      const coverage = gl.createTexture()!
      made.push(fbo, coverage)
      gl.bindTexture(gl.TEXTURE_2D, coverage); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, width, height)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
      const coverageFbo = this.framebuffer(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, coverage, 0))
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return { width, height, fbo, color, depthStencil, coverageFbo, coverage }
    })
    return this.target
  }
  private releaseTarget() {
    const gl = this.gl, t = this.target
    if (!t) return
    gl.deleteFramebuffer(t.fbo); gl.deleteFramebuffer(t.coverageFbo); gl.deleteRenderbuffer(t.color); gl.deleteRenderbuffer(t.depthStencil); gl.deleteTexture(t.coverage)
    this.target = undefined
  }

  private releaseMasks() {
    const gl = this.gl, m = this.maskTarget
    if (!m) return
    gl.deleteFramebuffer(m.fbo); gl.deleteFramebuffer(m.resolve)
    gl.deleteRenderbuffer(m.color); gl.deleteRenderbuffer(m.contact); gl.deleteRenderbuffer(m.stencil)
    gl.deleteTexture(m.array); gl.deleteTexture(m.contacts)
    this.maskTarget = undefined
  }

  private masks(width: number, height: number, fields: number): MaskTarget {
    const gl = this.gl, m = this.maskTarget, layers = Math.min(Math.ceil((MAX_SOURCES + 1) / 4) * 4, Math.max(4, Math.ceil(fields / 4) * 4))
    if (m?.width === width && m.height === height && m.layers >= layers) return m
    this.releaseMasks()
    const made: (WebGLFramebuffer | WebGLRenderbuffer | WebGLTexture)[] = []
    this.maskTarget = this.allocating(made, () => {
      const color = this.storage(gl.RGBA8, width, height), stencil = this.storage(gl.STENCIL_INDEX8, width, height)
      const contact = this.storage(gl.R8, width, height)
      made.push(color, contact, stencil)
      const fbo = this.framebuffer(() => {
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, contact)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, stencil)
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
      })
      made.push(fbo)
      const layersTexture = (format: number) => {
        const array = gl.createTexture()!
        made.push(array)
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, array); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, format, width, height, layers)
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
        return array
      }
      return { width, height, layers, fbo, color, contact, stencil, array: layersTexture(gl.RGBA8), contacts: layersTexture(gl.R8), resolve: gl.createFramebuffer()! }
    })
    return this.maskTarget
  }

  private upload(scene: Scene) {
    let uploaded = this.uploads.get(scene)
    if (!uploaded) { uploaded = this.flatArray(scene.vertices); this.uploads.set(scene, uploaded) }
    return uploaded
  }
  forget(scene: Scene) {
    const uploaded = this.uploads.get(scene)
    if (!uploaded) return
    this.gl.deleteBuffer(uploaded.buffer); this.gl.deleteVertexArray(uploaded.vao)
    this.uploads.delete(scene)
  }

  /** `paint`'s texture, uploaded if it is not yet, and kept from the sweep this frame; bound only when it was just made. */
  private keepTexture(paint: Pick<TexturePaint, 'source' | 'repeat' | 'smooth'>) {
    const gl = this.gl
    let entry = this.textures.get(paint.source)
    if (!entry) {
      const texture = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.source as TexImageSource)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      entry = { texture, used: this.frame, repeat: !paint.repeat, smooth: !paint.smooth }
      this.textures.set(paint.source, entry)
      this.current.texture = texture
    }
    entry.used = this.frame
    return entry
  }
  private texture(paint: Pick<TexturePaint, 'source' | 'repeat' | 'smooth'>) {
    const gl = this.gl
    const entry = this.keepTexture(paint)
    if (this.current.texture !== entry.texture) { gl.bindTexture(gl.TEXTURE_2D, entry.texture); this.current.texture = entry.texture }
    if (entry.repeat !== paint.repeat) {
      const wrap = paint.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); entry.repeat = paint.repeat
    }
    if (entry.smooth !== paint.smooth) {
      const filter = paint.smooth ? gl.LINEAR : gl.NEAREST
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); entry.smooth = paint.smooth
    }
    return entry.texture
  }
  private sweepTextures() {
    for (const [source, entry] of this.textures) if (this.frame - entry.used > 300) { this.gl.deleteTexture(entry.texture); this.textures.delete(source) }
  }

  /** Draw a frame. `scenes` holds the retained layers the plan names. */
  render(plan: Frame3DPlan, scenes: ReadonlyMap<string, Scene>, view: FrameView3D) {
    const gl = this.gl
    if (gl.isContextLost()) throw new Error('3D graphics context lost.')
    this.plan = plan; this.view = view
    // The programs with lamp slots for every source lighting the view: the ordinary ones, unless it has more.
    const sources = plan.lamps.length + plan.unmasked.length
    const set = (sources > MAX_LAMPS ? this.programSet(MAX_SOURCES) : null) ?? this.programSets.get(MAX_LAMPS)!
    this.slots = set === this.programSets.get(MAX_LAMPS) ? MAX_LAMPS : MAX_SOURCES
    if (sources > this.slots) throw new Error(`${sources} light sources for ${this.slots} lamp slots.`)
    this.flat = set.flat; this.cover = set.cover; this.mesh = set.mesh; this.airProgram = set.air
    // Today's renderer shares the context (world3d/compare.ts): whatever it set is not known here.
    this.st.forget()
    const target = this.resize(view.width, view.height)
    this.frame++
    if (this.frame % 120 === 0) this.sweepTextures()
    this.st.disable(gl.SCISSOR_TEST); this.st.disable(gl.CULL_FACE); this.st.disable(gl.DEPTH_TEST); this.st.disable(gl.STENCIL_TEST); this.st.disable(gl.BLEND)
    this.st.depthMask(false); this.st.colorMask(true, true, true, true)

    if (plan.structure && plan.structureRevision !== this.structure.revision) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.structure.buffer); gl.bufferData(gl.ARRAY_BUFFER, plan.structure, gl.STATIC_DRAW)
      this.structure.revision = plan.structureRevision
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.looseMesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, plan.loose, gl.STREAM_DRAW)

    const masks = this.masks(plan.mask.width, plan.mask.height, plan.lamps.length + (plan.daylight ? 1 : 0))
    if (!layerSkipped('3d-masks')) this.drawMasks(masks)
    this.sweepFields()

    // The world.
    gl.viewport(0, 0, view.width, view.height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    this.st.stencilMask(0xff); this.st.depthMask(true)
    gl.clearColor(0, 0, 0, 1); gl.clearStencil(0); gl.clearDepth(1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    this.st.enable(gl.STENCIL_TEST); this.st.enable(gl.BLEND); this.st.enable(gl.DEPTH_TEST); this.st.depthFunc(gl.LEQUAL)
    this.glassPlane = false; this.current.plane = -2
    this.st.blendEquation(gl.FUNC_ADD); this.st.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, masks.array)
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, masks.contacts)
    gl.activeTexture(gl.TEXTURE4)
    if (plan.region) this.regionTexture(plan.region)
    else {
      if (this.region) { gl.deleteTexture(this.region.texture); this.region = undefined }
      gl.bindTexture(gl.TEXTURE_2D, null)
    }
    gl.activeTexture(gl.TEXTURE0)
    this.current = { program: null, paint: -1, texture: null, placement: null, light: '', plane: -2 }
    gl.bindVertexArray(this.stream.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.stream.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, plan.vertices, gl.STREAM_DRAW)
    this.passes(plan.passes, plan.textures, target, 0, null, undefined, scenes, this.stream.vao)
    gl.bindVertexArray(null)
    this.st.disable(gl.STENCIL_TEST); this.st.disable(gl.BLEND); this.st.disable(gl.DEPTH_TEST); this.st.depthMask(false)
    for (const unit of [5, 4, 1, 0]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null) }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.blitFramebuffer(0, 0, view.width, view.height, 0, 0, view.width, view.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /**
   * Each field into its layer of the mask, multisampled then resolved: today's shadows into the first channel, group by
   * group (a group's bodies take none of its own shadows), then the wall fittings' slim shadows into the second.
   */
  private drawMasks(m: MaskTarget) {
    const gl = this.gl, plan = this.plan, mask = this.maskProgram
    gl.viewport(0, 0, m.width, m.height)
    gl.useProgram(mask.program); gl.uniform2f(mask.uniforms.size, m.width, m.height)
    const fields: readonly FieldPlan[] = plan.daylight ? [...plan.lamps, plan.daylight] : plan.lamps
    for (const [i, field] of fields.entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo)
      this.st.colorMask(true, true, true, true); this.st.stencilMask(0xff); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
      if (field.batches.length || field.fittings.count) {
        gl.bindVertexArray(this.fieldArray(field.vertices).vao)
        gl.uniform3f(mask.uniforms.place, field.origin[0] - plan.mask.x, field.origin[1] - plan.mask.y, plan.mask.zoom)
        this.st.enable(gl.STENCIL_TEST); this.st.enable(gl.BLEND); this.st.blendEquation(gl.FUNC_ADD); this.st.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        let stamp = 0
        const fill = (channel: 'r' | 'g', opacity: number) => {
          this.st.colorMask(channel === 'r', channel === 'g', false, false); this.st.stencilFunc(gl.EQUAL, stamp, 0xff); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
          gl.uniform4f(mask.uniforms.ink, opacity, opacity, 0, opacity); gl.drawArrays(gl.TRIANGLES, 0, 6)
        }
        const mark = (start: number, count: number) => {
          if (++stamp === 256) { gl.clear(gl.STENCIL_BUFFER_BIT); stamp = 1 }
          this.st.colorMask(false, false, false, false)
          this.st.stencilFunc(gl.ALWAYS, stamp, 0xff); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
          gl.drawArrays(gl.TRIANGLES, start, count)
        }
        for (const batch of field.batches) {
          mark(batch.start, batch.shadows)
          if (batch.bodies) { this.st.stencilFunc(gl.ALWAYS, 0, 0xff); gl.drawArrays(gl.TRIANGLES, batch.start + batch.shadows, batch.bodies) }
          fill('r', batch.opacity)
        }
        if (field.fittings.count) { mark(field.fittings.start, field.fittings.count); fill('g', 1) }
        this.st.disable(gl.STENCIL_TEST); this.st.disable(gl.BLEND); this.st.colorMask(true, true, true, true)
      }
      // MAX keeps the foremost contact where strips overlap. Crates are opaque and
      // fading figures are on the play plane, so the winning coverage goes with it.
      const strips = field.strips
      if (strips && (strips.runs.length || strips.things.length)) {
        gl.bindVertexArray(this.pairs.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pairs.buffer)
        gl.bufferData(gl.ARRAY_BUFFER, strips.vertices, gl.STREAM_DRAW)
        gl.uniform3f(mask.uniforms.place, strips.origin[0] - plan.mask.x, strips.origin[1] - plan.mask.y, plan.mask.zoom)
        // Both attachments share a colour mask. MAX with zero leaves structure's red channel intact.
        this.st.enable(gl.BLEND); this.st.blendEquation(gl.MAX); this.st.colorMask(true, false, true, false)
        for (const run of strips.runs) {
          gl.uniform4f(mask.uniforms.ink, 0, 0, run.opacity, 0)
          gl.uniform1f(mask.uniforms.contact, run.opacity * run.near / CUT_Z)
          gl.drawArrays(gl.TRIANGLES, run.start, run.count)
        }
        gl.uniform1f(mask.uniforms.contact, 0)
        this.st.colorMask(false, false, false, true)
        const lamp = plan.lamps[i]
        if (lamp) gl.uniform3f(mask.uniforms.source, lamp.x - plan.mask.x, lamp.y - plan.mask.y, 1)
        else gl.uniform3f(mask.uniforms.source, DAYLIGHT_DIRECTION.x, DAYLIGHT_DIRECTION.y, 0)
        for (const run of strips.things) {
          const ball = run.sphere
          if (ball) gl.uniform4f(mask.uniforms.ink, ball[0] - plan.mask.x, ball[1] - plan.mask.y, ball[2], -1)
          else gl.uniform4f(mask.uniforms.ink, 0, 0, 0, run.opacity)
          gl.drawArrays(gl.TRIANGLES, run.start, run.count)
        }
        this.st.blendEquation(gl.FUNC_ADD); this.st.disable(gl.BLEND); this.st.colorMask(true, true, true, true)
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.resolve)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.fbo)
      const resolve = (source: number, texture: WebGLTexture) => {
        gl.readBuffer(source)
        gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, i)
        gl.blitFramebuffer(0, 0, m.width, m.height, 0, 0, m.width, m.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      }
      resolve(gl.COLOR_ATTACHMENT0, m.array)
      // An empty blue channel short-circuits stripShade before it samples contacts.
      if (strips?.runs.length) resolve(gl.COLOR_ATTACHMENT1, m.contacts)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null)
  }

  private region?: { texture: WebGLTexture; revision: number | symbol; width: number; height: number }
  /** The lighting regions' field, uploaded when it changes. */
  private regionTexture(field: NonNullable<Frame3DPlan['region']>) {
    const gl = this.gl
    const region = this.region ??= { texture: gl.createTexture()!, revision: -1, width: 0, height: 0 }
    gl.bindTexture(gl.TEXTURE_2D, region.texture)
    if (region.revision === field.revision) return region.texture
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    if ('tiles' in field) {
      // The shader reads only red. A single byte per pixel keeps the whole static
      // field within the texture budget, without keeping a room-sized canvas.
      region.revision = -1
      region.width = region.height = 0
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, field.width, field.height, 0, gl.RED, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      field.tiles((x, y, source) => gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RED, gl.UNSIGNED_BYTE, source))
    } else {
      // A scroll changes the entire crop, but its storage stays the same size.
      // Only apply a partial update to the exact preceding revision.
      const { width, height } = field.source
      const patch = region.revision === field.revision - 1 ? field.changed : undefined
      if (region.width !== width || region.height !== height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field.source)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        region.width = width; region.height = height
      } else if (patch) {
        const { x, y, w, h } = patch
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y)
        try { gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, field.source) }
        finally { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0) }
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, field.source)
      }
    }
    region.revision = field.revision
    return region.texture
  }

  private lightUniforms(u: Program['uniforms']) {
    const gl = this.gl, plan = this.plan, a: number[] = [], b: number[] = []
    for (const lamp of [...plan.lamps, ...plan.unmasked]) { a.push(lamp.x, lamp.y, 0, lamp.fade); b.push(lamp.aimX, lamp.aimY, lamp.halfAngle, 0) }
    while (a.length < this.slots * 4) { a.push(0, 0, 0, 0); b.push(1, 0, 0, 0) }
    const off = layerSkipped('3d-lamp-light')
    gl.uniform4fv(u.lampA, a); gl.uniform4fv(u.lampB, b); gl.uniform1i(u.lampCount, off ? 0 : plan.lamps.length)
    if (u.lampTotal !== undefined) gl.uniform1i(u.lampTotal, off ? 0 : plan.lamps.length + plan.unmasked.length)
    gl.uniform1i(u.masks, 1)
    if (u.contacts !== undefined) gl.uniform1i(u.contacts, 5)
    if (u.region !== undefined) { gl.uniform1i(u.region, 4); gl.uniform1f(u.regionOn, plan.region ? 1 : 0) }
    if (u.regionRect !== undefined) gl.uniform4f(u.regionRect, ...(plan.region?.rect ?? [0, 0, 1, 1]))
    gl.uniform4f(u.maskRect, plan.mask.x, plan.mask.y, plan.mask.w, plan.mask.h)
    gl.uniform4f(u.room, ...plan.room)
    gl.uniform1f(u.ambient, plan.ambient)
    if (u.day !== undefined) gl.uniform1f(u.day, plan.day ? 1 : 0)
  }

  /** The frame each program last had the frame's own uniforms (size and lamps): a program keeps them, so once a frame does. */
  private framed = new WeakMap<WebGLProgram, number>()
  private frameUniforms(p: Program) {
    if (this.framed.get(p.program) === this.frame) return
    this.gl.uniform2f(p.uniforms.size, this.view.width, this.view.height)
    this.lightUniforms(p.uniforms)
    this.framed.set(p.program, this.frame)
  }

  private useProgram(p: Program) {
    const gl = this.gl
    if (this.current.program === p.program) return false
    gl.useProgram(p.program); this.current.program = p.program
    this.frameUniforms(p)
    this.current.light = ''; this.current.paint = -1; this.current.placement = null; this.current.plane = -2
    return true
  }
  private setPlane(p: Program, index: number | undefined) {
    const key = index ?? -1
    if (this.current.plane === key) return
    this.current.plane = key
    const plane = index === undefined ? undefined : this.plan.planes[index]
    const u = p.uniforms, gl = this.gl
    const glass = !!plane?.glass
    // A mesh between two flat passes can have changed the depth mask even
    // if both planes are glass. GlState already skips redundant GL calls.
    this.glassPlane = glass
    if (this.st.isEnabled(gl.DEPTH_TEST)) this.st.depthMask(!glass)
    if (!plane) {
      // Art with no plane is on the play plane.
      const z = this.view.zoom
      gl.uniform3f(u.plane, z, -this.view.x * z, -this.view.y * z); gl.uniform1f(u.planeDepth, depthNdc(0)); gl.uniform4f(u.surface, 0, 1, 1, 0)
      return
    }
    gl.uniform3f(u.plane, plane.scale, plane.e, plane.f); gl.uniform1f(u.planeDepth, depthNdc(plane.depthZ))
    gl.uniform4f(u.surface, plane.z, plane.share, plane.anySide ? 1 : 0, plane.self)
  }
  private setLight(p: Program, light: Light | null) {
    const floor = light?.floor ?? 0, key = `${floor}`
    if (this.current.light === key) return
    this.gl.uniform3f(p.uniforms.light, floor, 1, 1); this.current.light = key
  }
  private useFlat(paint: number, textures: readonly TexturePaint[], texture: number, light: Light | null, plane: number | undefined) {
    const gl = this.gl, u = this.flat.uniforms, current = this.current
    this.useProgram(this.flat)
    this.setPlane(this.flat, plane)
    this.setLight(this.flat, light)
    const mode = texture >= 0 && paint !== 2 ? 1 : paint
    if (current.paint !== mode) { gl.uniform1i(u.paint, mode); current.paint = mode; if (mode === 1) gl.uniform1i(u.image, 0) }
    if (mode === 1) {
      const t = textures[texture]
      this.texture(t)
      if (current.placement !== t) {
        const m = t.toTexture
        gl.uniformMatrix3fv(u.placement, false, [m.a, m.b, 0, m.c, m.d, 0, m.e, m.f, 1]); current.placement = t
      }
    }
  }
  /**
   * The flat program for a pass that writes only the stencil (a fill's or clip's winding, a clip's cover, an unclip):
   * its coverage mode, which returns before the lighting. Colour is masked, so nothing it gives is seen, and the same
   * program places the same samples; but the lit shader loops over every lamp for every pixel, and a backdrop's clips
   * cover the whole view several times over.
   */
  private useStencil(textures: readonly TexturePaint[], light: Light | null, plane: number | undefined) {
    this.useFlat(2, textures, -1, light, plane)
  }
  private draw(range: { first: number; count: number }) { if (range.count) this.gl.drawArrays(this.gl.TRIANGLES, range.first, range.count) }

  /** Colour passes test and write depth; stencil-only passes do neither. */
  private depth(on: boolean) {
    const gl = this.gl
    if (on) { this.st.enable(gl.DEPTH_TEST); this.st.depthMask(!this.glassPlane) } else { this.st.disable(gl.DEPTH_TEST); this.st.depthMask(false) }
  }
  /** Whether the plane art is drawn on is glass (PlanePlan.glass): colour passes then test depth without writing it. */
  private glassPlane = false
  private wind(range: { first: number; count: number }, depth: number, evenOdd: boolean) {
    const gl = this.gl
    this.st.colorMask(false, false, false, false); this.depth(false)
    this.st.stencilFunc(gl.EQUAL, depth << 4, 0xf0)
    if (evenOdd) { this.st.stencilMask(0x01); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT) }
    else {
      this.st.stencilMask(0x0f)
      this.st.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); this.st.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP)
    }
    this.draw(range)
    this.st.colorMask(true, true, true, true); this.depth(true)
  }

  private passes(passes: readonly Pass[], textures: readonly TexturePaint[], target: Target, depthOffset: number, inherited: Light | null, inheritedPlane: number | undefined,
    scenes: ReadonlyMap<string, Scene>, vao: WebGLVertexArrayObject) {
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i]
      const plane = 'plane' in pass && pass.plane !== undefined ? pass.plane : inheritedPlane
      if (pass.kind === 'scene') {
        const scene = scenes.get(pass.name)
        if (!scene || layerSkipped(pass.name === 'backdrop' ? '3d-backdrop' : pass.name === 'terrain' ? '3d-terrain' : '3d-covers')) continue
        const uploaded = this.upload(scene)
        // A kept scene's textures stay uploaded while it is drawn, though the passes that read them are out of view:
        // left to the sweep, they were deleted and uploaded again mid-play when the camera came back to them.
        for (const paint of scene.textures) this.keepTexture(paint)
        this.gl.bindVertexArray(uploaded.vao)
        this.passes(scene.passes, scene.textures, target, depthOffset + pass.depth, pass.light ?? inherited, plane, scenes, uploaded.vao)
        this.gl.bindVertexArray(vao)
        continue
      }
      if (pass.kind === 'effect') { this.air(pass.name, depthOffset + pass.depth, vao); continue }
      if (pass.kind === 'mesh') { if (!layerSkipped('3d-meshes')) this.drawMesh(pass.name, depthOffset + pass.depth, vao); continue }
      // Art that can touch no pixel of the canvas is left out (cull3d.ts); an off-canvas clip with all it holds and its unclip.
      const last = leftOutThrough(passes, i, plane === undefined ? undefined : this.plan.planes[plane], this.view)
      if (last >= 0) { i = last; continue }
      if (pass.kind === 'stencil-fill' && layerSkipped('3d-stencil-fills') || pass.kind === 'thin-max' && layerSkipped('3d-thin-max')) continue
      this.pass(pass, textures, target, depthOffset, inherited, plane)
    }
  }

  /** The light in the air over the whole view: the beam under the lamps, or their glow. */
  private air(name: 'beam' | 'unbeam' | 'glow', depth: number, vao: WebGLVertexArrayObject) {
    const plan = this.plan
    if (name === 'unbeam' || !plan.lamps.length || (plan.day && name !== 'glow') || (name === 'beam' && plan.beam <= 0)) return
    const gl = this.gl, { program, uniforms: u } = this.airProgram
    gl.useProgram(program); this.current.program = program
    this.frameUniforms(this.airProgram)
    gl.uniform3f(u.air, plan.air.scale, plan.air.e, plan.air.f); gl.uniform3f(u.bulbs, plan.glow.scale, plan.glow.e, plan.glow.f)
    gl.uniform1f(u.beam, plan.beam); gl.uniform1f(u.ambient, plan.lampAmbient); gl.uniform1i(u.mode, name === 'glow' ? 1 : 0)
    this.depth(false)
    this.st.stencilMask(0); this.st.stencilFunc(gl.EQUAL, depth << 4, 0xf0); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
    gl.bindVertexArray(this.quad.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(vao)
    this.depth(true)
  }

  private meshUniforms = { frame: -1, share: NaN, wedge: NaN, ground: NaN, thing: NaN, opacity: NaN }
  private drawMesh(name: string, depth: number, vao: WebGLVertexArrayObject) {
    const plan = this.plan, mesh = plan.meshes.get(name)
    if (!mesh || !mesh.range.count) return
    const gl = this.gl, p = this.mesh, u = p.uniforms
    this.useProgram(p)
    // The camera's uniforms are the frame's, and a program keeps its uniforms: set once a frame, and a mesh's own
    // values only when they differ from the last mesh's.
    const kept = this.meshUniforms
    if (kept.frame !== this.frame) {
      gl.uniform2f(u.vanishing, plan.vanishing.x, plan.vanishing.y); gl.uniform2f(u.view, this.view.x, this.view.y); gl.uniform1f(u.zoom, this.view.zoom)
      gl.uniform2f(u.roundCut, plan.rounding.cut[0], plan.rounding.cut[1]); gl.uniform2f(u.roundPlay, plan.rounding.play[0], plan.rounding.play[1])
      gl.uniform2f(u.roundWall, plan.rounding.wall[0], plan.rounding.wall[1])
      kept.frame = this.frame; kept.share = kept.wedge = kept.ground = kept.thing = kept.opacity = NaN
    }
    const share = mesh.share ?? SOLID_SHARE, wedge = mesh.wedge ? 1 : 0, ground = mesh.ground ? 1 : 0, thing = mesh.thing ? 1 : 0
    if (kept.share !== share) { gl.uniform1f(u.meshShare, share); kept.share = share }
    if (kept.wedge !== wedge) { gl.uniform1f(u.meshWedge, wedge); kept.wedge = wedge }
    if (kept.ground !== ground) { gl.uniform1f(u.meshGround, ground); kept.ground = ground }
    if (kept.thing !== thing) { gl.uniform1f(u.meshThing, thing); kept.thing = thing }
    const opacity = mesh.android?.opacity ?? 1
    // A solid silhouette emerges from the black doorway, then takes the
    // room light. Keep rails and the pod cradle behind it during the reveal.
    const alpha = Math.min(1, opacity * 6)
    if (kept.opacity !== opacity) { gl.uniform2f(u.meshFade, opacity, alpha); kept.opacity = opacity }
    if (mesh.android) {
      const a = mesh.android
      gl.uniform4fv(u.bones, a.occ)
      gl.uniform4fv(u.helmetPos, a.head)
      gl.uniform4fv(u.helmetBasis, a.u)
      gl.uniform4fv(u.bodySpine, a.spine)
      gl.uniform4fv(u.bodyFace, a.faceColor)
      gl.uniform4fv(u.bodyMark, a.mark)
      // The same bounded texture lifetime and context restoration as other artwork.
      this.texture({ source: faceMask(a), repeat: false, smooth: true })
      gl.uniform1i(u.markings, 0)
    }
    this.depth(true); if (mesh.depthAlways) this.st.depthFunc(gl.ALWAYS); this.st.depthMask(!mesh.glass)
    this.st.stencilMask(0); this.st.stencilFunc(gl.EQUAL, depth << 4, 0xf0); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
    gl.bindVertexArray(mesh.buffer === 'structure' ? this.structure.vao : this.looseMesh.vao)
    // Fade the visible shell as one image. Resolve its depth before blending
    // so the rear arm, joints and inside of the helmet cannot shine through.
    if (alpha < 1) {
      this.st.colorMask(false, false, false, false)
      gl.drawArrays(gl.TRIANGLES, mesh.range.first, mesh.range.count)
      this.st.colorMask(true, true, true, true)
      this.st.depthFunc(gl.EQUAL)
    }
    gl.drawArrays(gl.TRIANGLES, mesh.range.first, mesh.range.count)
    gl.bindVertexArray(vao)
    if (mesh.depthAlways || alpha < 1) this.st.depthFunc(gl.LEQUAL)
  }

  private pass(pass: Exclude<Pass, { kind: 'scene' | 'effect' | 'mesh' }>, textures: readonly TexturePaint[], target: Target, offset: number, inherited: Light | null,
    plane: number | undefined) {
    const gl = this.gl, view = this.view
    const light = 'light' in pass ? pass.light ?? inherited : inherited
    const depth = pass.depth + offset
    switch (pass.kind) {
      case 'clear':
      case 'direct':
        this.useFlat(0, textures, pass.kind === 'clear' ? -1 : pass.texture, light, plane)
        this.st.stencilMask(0); this.st.stencilFunc(gl.EQUAL, depth << 4, 0xf0); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
        if (pass.kind === 'clear') this.st.blendFunc(gl.ZERO, gl.ZERO)
        this.draw(pass.draw)
        if (pass.kind === 'clear') this.st.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        break
      case 'stencil-fill':
        this.useStencil(textures, light, plane)
        this.wind(pass.wind, depth, pass.evenOdd)
        this.useFlat(0, textures, pass.texture, light, plane)
        this.st.stencilMask(0x0f); this.st.stencilFunc(gl.NOTEQUAL, 0, 0x0f); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
        // A sample the winding counted but the depth test refuses keeps its count: clear it either way.
        this.st.stencilOpSeparate(gl.FRONT_AND_BACK, gl.KEEP, gl.ZERO, gl.ZERO)
        this.draw(pass.cover)
        break
      case 'stroke-once':
        this.useFlat(0, textures, pass.texture, light, plane)
        this.st.stencilMask(0x0f); this.st.stencilFunc(gl.EQUAL, depth << 4, 0xff); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.INCR)
        this.draw(pass.draw)
        this.st.colorMask(false, false, false, false); this.depth(false)
        this.st.stencilFunc(gl.NOTEQUAL, 0, 0x0f); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
        this.draw(pass.draw)
        this.st.colorMask(true, true, true, true); this.depth(true)
        break
      case 'thin-max': {
        const p = plane === undefined ? undefined : this.plan.planes[plane]
        const scale = p?.scale ?? view.zoom, e = p?.e ?? -view.x * view.zoom, f = p?.f ?? -view.y * view.zoom
        const x0 = Math.max(0, Math.floor(pass.box.x0 * scale + e)), y0 = Math.max(0, Math.floor(pass.box.y0 * scale + f))
        const x1 = Math.min(view.width, Math.ceil(pass.box.x1 * scale + e)), y1 = Math.min(view.height, Math.ceil(pass.box.y1 * scale + f))
        if (x1 <= x0 || y1 <= y0) break
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.coverageFbo)
        this.st.disable(gl.STENCIL_TEST); this.depth(false); this.st.enable(gl.SCISSOR_TEST); gl.scissor(x0, view.height - y1, x1 - x0, y1 - y0)
        this.st.blendEquation(gl.MAX); this.st.blendFunc(gl.ONE, gl.ONE)
        gl.bindTexture(gl.TEXTURE_2D, null); this.current.texture = null
        this.useFlat(2, textures, -1, light, plane)
        this.draw(pass.draw)
        this.st.blendEquation(gl.FUNC_ADD); this.st.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); this.st.enable(gl.STENCIL_TEST); this.depth(true)
        this.useProgram(this.cover)
        this.setPlane(this.cover, plane)
        this.setLight(this.cover, light)
        gl.uniform4f(this.cover.uniforms.tone, ...pass.color)
        gl.bindTexture(gl.TEXTURE_2D, target.coverage); gl.uniform1i(this.cover.uniforms.coverage, 0); this.current.texture = target.coverage
        this.st.stencilMask(0); this.st.stencilFunc(gl.EQUAL, depth << 4, 0xf0); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
        this.draw(pass.cover)
        gl.bindTexture(gl.TEXTURE_2D, null); this.current.texture = null
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.coverageFbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
        this.st.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
        break
      }
      case 'clip':
        this.useStencil(textures, light, plane)
        this.wind(pass.wind, depth, pass.evenOdd)
        this.st.colorMask(false, false, false, false); this.depth(false)
        this.st.stencilMask(0xff); this.st.stencilFunc(gl.NOTEQUAL, (depth + 1) << 4, 0x0f); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        this.draw(pass.cover)
        this.st.colorMask(true, true, true, true); this.depth(true)
        break
      case 'unclip':
        this.useStencil(textures, light, plane)
        this.st.colorMask(false, false, false, false); this.depth(false)
        this.st.stencilMask(0xf0); this.st.stencilFunc(gl.LESS, depth << 4, 0xf0); this.st.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        this.draw(pass.cover)
        this.st.colorMask(true, true, true, true); this.depth(true)
        break
    }
  }

  dispose() {
    this.listening.abort()
    if (this.lost || this.gl.isContextLost()) return
    const gl = this.gl
    for (const scene of [...this.uploads.keys()]) this.forget(scene)
    this.sweepFields(true)
    for (const entry of this.textures.values()) gl.deleteTexture(entry.texture)
    this.textures.clear()
    this.releaseTarget()
    this.releaseMasks()
    if (this.region) gl.deleteTexture(this.region.texture)
    for (const { buffer, vao } of [this.stream, this.pairs, this.quad, this.structure, this.looseMesh]) { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao) }
    for (const set of this.programSets.values()) if (set) for (const { program } of [set.flat, set.cover, set.mesh, set.air]) gl.deleteProgram(program)
    gl.deleteProgram(this.maskProgram.program)
  }
}

/** The depth buffer's value for a plane at `z` (space.ts depthOf, in normalized device coordinates). */
function depthNdc(z: number) {
  const n = LENS - DEPTH_RANGE, f = LENS + DEPTH_RANGE, d = LENS + z
  return (f + n) / (f - n) - 2 * f * n / ((f - n) * d)
}
