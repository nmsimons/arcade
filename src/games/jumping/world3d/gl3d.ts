/**
 * Draws a 3D world frame with WebGL 2 (docs/jumping-3d-renderer.md): flat art on its planes and solids through one
 * projection into one multisampled target with one depth buffer, lit by real lamps.
 *
 * Flat art comes from the recorder as the 2D renderer's does (webgl/glFrame.ts), and keeps that renderer's clips,
 * winding fills, hairlines and sprites; each pass is placed by its plane's own transform (world3d/space.ts) at that
 * plane's depth. Solids are meshes (world3d/meshes.ts) through the true perspective projection.
 *
 * Light is computed for each fragment where it lies in the room. A lamp is a point with a true cone; a point is lit
 * when it is inside the cone, its surface faces the lamp, and nothing stands between. Structure fills the room's
 * depth, so whether it blocks a lamp depends only on the side view: each lamp's structure shadows are drawn as today
 * (lampShadowGeometry) into a layer of a mask over the room's side view, read at the fragment's x and y. Loose
 * things (the robots, lamp shades, plates) shadow in true 3D through a map of six faces around each lamp, which keeps
 * the distance to the nearest loose thing and which thing it is, so a receiver can skip itself. Lamps combine by the
 * brightest; the light is flat inside the cone with an edge no wider than two units, and hard shadows.
 */
import type { Pass, Scene, TexturePaint } from '../webgl/scene.ts'
import { VERTEX_BYTES } from '../webgl/scene.ts'
import type { Light } from '../webgl/recorder.ts'
import type { ShadowBatch } from '../lightingGpuShadows.ts'
import { softwareRenderer } from '../webgl/glFrame.ts'
import { CUT_Z, DEPTH_RANGE, LENS, WALL_Z } from './space.ts'
import { MESH_BYTES } from './meshes.ts'
import type { MeshRange } from './meshes.ts'

export const MAX_LAMPS = 8
/** The colour of the room's ambient light at night, times the ambient level: cool, so the unlit wall reads blue-grey. */
export const NIGHT_AMBIENT = [.7, .87, .94] as const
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
/** The colour of the light in the air on the wall (beam and glow), which never falls on figures: a deeper amber. */
export const AIR_LIGHT = [1, .75, .45] as const
const glslColor = (c: readonly number[]) => `vec3(${c.map(n => n.toFixed(3)).join(', ')})`
/** How much of a lamp a solid's faces take (structure, crates, shades); figures take all of it, the wall less. */
export const SOLID_SHARE = .5
/** The sun's shadow map, in texels a side (two layers: structure, and loose things with their identities). */
export const SUN_SIZE = 2048
/** By day a surface the sun does not reach is at this share of its value (section 6.3). */
export const SUN_SHADE = .88
/** Each face of a lamp's loose shadow map, in texels. */
export const LOOSE_SIZE = 512

/** How a plane's art takes light: `share` of a lamp, facing the viewer or taking light from any side, and the loose thing it is. */
export interface PlanePlan {
  /** World units on the plane to canvas pixels: scale and offset. */
  scale: number; e: number; f: number
  /** Where the plane is (for its light) and the depth it is tested at. */
  z: number; depthZ: number
  share: number; anySide: boolean; self: number
}
export interface LampPlan3D {
  x: number; y: number; z: number; aimX: number; aimY: number; halfAngle: number; fade: number
  /** The identity of the lamp's own shade and arm, which never shadow its own light. */
  fixture: number
  /** Whether the things hugging the wall (the casters' first `wallCasters` vertices) shadow its light. */
  wallCasters: boolean
  /** The structure shadows, in the mask's canvas pixels: a quad over the mask first, then each group's shadows and bodies. */
  vertices: Float32Array; batches: readonly ShadowBatch[]
}
/**
 * `glass`: translucent, tested against depth but leaving it, so what stands behind or in it still draws. `share`
 * and `wedge`: how much of a lamp it takes and whether by the side view's wedge, as wall paint does (solids take
 * half a lamp by the true cone).
 */
export interface MeshPlan { buffer: 'structure' | 'loose'; range: MeshRange; depthAlways?: boolean; glass?: boolean; share?: number; wedge?: boolean }
export interface Frame3DPlan {
  passes: readonly Pass[]; textures: readonly TexturePaint[]; vertices: Uint8Array
  planes: readonly PlanePlan[]
  meshes: ReadonlyMap<string, MeshPlan>
  /** The loose solids: drawn ones and shadow-only ones together, and which of them cast. */
  loose: Float32Array; casters: MeshRange; wallCasters: number
  /** The structure, when it changed (a new level): uploaded and kept. */
  structure?: Float32Array; structureRevision: number
  /** How many of the structure's vertices (the authored pieces, first) cast in the sun. */
  sunStructure: number
  lamps: readonly LampPlan3D[]
  /** The side-view rectangle the masks cover (world units) and their size in pixels. */
  mask: { x: number; y: number; w: number; h: number; width: number; height: number; zoom: number }
  ambient: number; day: boolean; beam: number; lampAmbient: number
  /** A level's lighting regions at night: today's air field over the mask's rectangle, and when it last changed. */
  region?: { source: TexImageSource; revision: number }
  room: readonly [number, number, number, number]
  /** The vanishing point (world), and each plane's rounding at the cut, the play plane and the wall (canvas pixels). */
  vanishing: { x: number; y: number }; rounding: { cut: readonly number[]; play: readonly number[]; wall: readonly number[] }
  /** The lamp plane's transform, for the light in the air. */
  air: { scale: number; e: number; f: number }
  /** By day, the sun's map: its axes, the rectangle it covers across them (start and side, world units), and its depth range. */
  sun?: SunPlan
}
export interface SunPlan {
  right: readonly number[]; up: readonly number[]; forward: readonly number[]
  u0: number; v0: number; side: number; d0: number; d1: number
}
export interface FrameView3D { x: number; y: number; zoom: number; width: number; height: number }

const D = LENS.toFixed(1), NEAR = (LENS - DEPTH_RANGE).toFixed(1), FAR = (LENS + DEPTH_RANGE).toFixed(1)

/** Faces of a loose shadow map: forward, right and up for each. */
const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
] as const
const vec3 = (v: readonly number[]) => `vec3(${v.map(n => n.toFixed(1)).join(',')})`
const FACE_GLSL = `
const vec3 FACE_F[6] = vec3[6](${FACES.map(f => vec3(f[0])).join(',')});
const vec3 FACE_R[6] = vec3[6](${FACES.map(f => vec3(f[1])).join(',')});
const vec3 FACE_U[6] = vec3[6](${FACES.map(f => vec3(f[2])).join(',')});`

const LIGHT = `
uniform vec4 lampA[${MAX_LAMPS}];   // x, y, z, fade
uniform vec4 lampB[${MAX_LAMPS}];   // aim x, aim y, half angle, loose map (0 none, 1 present)
uniform int lampCount;
uniform highp sampler2DArray masks;
uniform highp sampler2DArray loose;
uniform vec4 maskRect;              // world x, y, w, h
uniform vec4 room;
uniform float ambient, day, regionOn;
uniform highp sampler2D region;     // a level's lighting regions at night: today's air field, over the mask's rectangle
uniform highp sampler2DArray sunMap;
uniform vec3 sunR, sunU, sunF;
uniform vec4 sunRect;               // u0, v0, side, depth range
uniform float sunD0;
${FACE_GLSL}
float decodeDistance(vec4 t) { return (floor(t.r * 255. + .5) * 256. + floor(t.g * 255. + .5)) / 65535. * 4096.; }
// Whether the loose things let lamp i reach the point at d from it; a receiver never shadows itself.
float looseVisible(int i, vec3 d, float self) {
  vec3 a = abs(d);
  int face = a.x >= a.y && a.x >= a.z ? (d.x > 0. ? 0 : 1) : a.y >= a.z ? (d.y > 0. ? 2 : 3) : (d.z > 0. ? 4 : 5);
  float forward = dot(d, FACE_F[face]);
  vec2 uv = vec2(dot(d, FACE_R[face]), dot(d, FACE_U[face])) / forward * .5 + .5;
  vec4 t = texture(loose, vec3(uv, float(i * 6 + face)));
  float id = floor(t.b * 255. + .5);
  if (id < .5 || abs(id - self) < .5) return 1.;
  float distance = length(d);
  return decodeDistance(t) < distance - 1.5 - distance * .002 ? 0. : 1.;
}
// The brightest lamp reaching P on a surface facing N (zero for one taking light from any side). The back wall and
// the art on it take a lamp by the side view's wedge, the beam's own shape (wedge 1); solids by the true cone.
float lampLight(vec3 P, vec3 N, float self, float wedge) {
  float best = 0.;
  if (P.x < room.x || P.y < room.y || P.x > room.z || P.y > room.w) return 0.;
  for (int i = 0; i < ${MAX_LAMPS}; i++) {
    if (i >= lampCount) break;
    vec3 L = lampA[i].xyz, d = P - L;
    if (dot(N, N) > .5 && dot(N, d) >= 0.) continue;
    vec2 aim = lampB[i].xy;
    float halfAngle = lampB[i].z, t = dot(d.xy, aim);
    float r = wedge > .5 ? abs(dot(d.xy, vec2(-aim.y, aim.x))) : length(d - vec3(aim * t, 0.));
    float len = wedge > .5 ? length(d.xy) : length(d);
    float interior = t * sin(halfAngle) - r * cos(halfAngle);
    float angular = len < .00001 ? 0. : acos(clamp(t / len, -1., 1.)) / halfAngle;
    float cone = max(smoothstep(0., 1., interior / 2.), 1. - smoothstep(0., 1., (angular - .95) / .05));
    if (cone <= 0. || lampA[i].w * cone <= best) continue;
    // Structure's shadows, read in the side view just off the surface.
    vec2 uv = (P.xy + N.xy * .75 - maskRect.xy) / maskRect.zw;
    float visible = 1. - texture(masks, vec3(uv, float(i))).r;
    if (visible <= 0.) continue;
    if (lampB[i].w > .5) visible *= looseVisible(i, d, self);
    best = max(best, cone * visible * lampA[i].w);
  }
  return best;
}
// Whether the sun reaches P on a surface facing N (zero for one taking light from any side): the sun's map holds the
// nearest structure and the nearest loose thing (and which it is) along each ray; a receiver never shadows itself.
float sunLight(vec3 P, vec3 N, float self) {
  if (dot(N, N) > .5 && dot(N, sunF) >= -.001) return 0.;
  vec3 Q = P + (dot(N, N) > .5 ? N * .75 : -sunF * .75);
  vec2 uv = (vec2(dot(Q, sunR), dot(Q, sunU)) - sunRect.xy) / sunRect.z;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 1.;
  float d = dot(Q, sunF) - sunD0, bias = 1. + sunRect.z / ${SUN_SIZE.toFixed(1)} * 2.;
  if (decodeDistance(texture(sunMap, vec3(uv, 0.))) / 4096. * sunRect.w < d - bias) return 0.;
  vec4 t = texture(sunMap, vec3(uv, 1.));
  float id = floor(t.b * 255. + .5);
  if (id > .5 && abs(id - self) > .5 && decodeDistance(t) / 4096. * sunRect.w < d - bias) return 0.;
  return 1.;
}
// At night the room's ambient light is cool and the lamps are warm; the art's own colours are untouched. Day is neutral.
const vec3 NIGHT_AMBIENT = ${glslColor(NIGHT_AMBIENT)};
const vec3 LAMP_TINT = ${glslColor(LAMP_LIGHT)}, WALL_LAMP_TINT = ${glslColor(WALL_LAMP_LIGHT)};
vec3 exposureAt(vec3 P, vec3 N, float share, float self, float wedge) {
  if (day > .5) return vec3(mix(${SUN_SHADE.toFixed(3)}, 1., sunLight(P, N, self)));
  // A level with lighting regions takes its ambient from today's air field: Night regions at its dark level, cool; Day
  // regions and the daylight through their openings at its day level, neutral, as by day.
  float a = ambient, dayness = 0.;
  if (regionOn > .5) {
    // A face reads the air a few units off it: the field is coarser than the screen, and a texel straddling rock and
    // air striped the rock's sloping tops.
    float f = texture(region, (P.xy + N.xy * 4. - maskRect.xy) / maskRect.zw).r;
    a = max(ambient, f); dayness = clamp((f - ${REGION_DARK.toFixed(2)}) / ${(REGION_DAY - REGION_DARK).toFixed(2)}, 0., 1.);
  }
  return mix(a * NIGHT_AMBIENT, vec3(a), dayness) + (1. - a) * share * lampLight(P, N, self, wedge) * (wedge > .5 && share < .99 ? WALL_LAMP_TINT : LAMP_TINT);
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
void main() {
  world = position; facing = normal; tint = color; thing = extra; ball = ballMark;
  gl_Position = project(position);
}`
const MESH_FRAGMENT = `#version 300 es
precision highp float;
in vec3 world;
in vec3 facing;
in vec4 tint;
in vec2 thing;
flat in float ball;
out vec4 color;
uniform float meshShare, meshWedge;
${LIGHT}
// A ball: a few flat bands of value by the real light, and today's mark (a dark dot, and on a heavy ball two pale
// ones either side) turning with the roll.
vec3 ballColor(vec3 n) {
  bool heavy = ball > 500.;
  float roll = mod(ball, 100.);
  vec3 base = tint.rgb, e;
  if (day > .5) {
    float k = -dot(n, sunF), sun = sunLight(world, n, thing.x);
    e = vec3(k < -.17 ? ${SUN_SHADE.toFixed(3)} * .86 : mix(${SUN_SHADE.toFixed(3)}, 1., sun));
    if (sun > .5 && k > .75) base = mix(base, vec3(1., .97, .9), .14);
  } else e = exposureAt(world, n, ${SOLID_SHARE.toFixed(2)}, thing.x, 0.);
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
void main() {
  if (ball > 50.) { color = vec4(ballColor(normalize(facing)), 1.); return; }
  // Solids take half a lamp (meshShare): at full share a lit top reached its material's day value and read as a pale
  // slab. Wall paint off the wall (a loose panel's face) takes the wall's share and wedge.
  vec3 e = exposureAt(world, facing, meshShare, thing.x, meshWedge);
  color = vec4(tint.rgb * max(e, vec3(thing.y)) * tint.a, tint.a);
}`

// A lamp's loose map: each face a 90 degree perspective from the lamp, keeping distance and identity.
const LOOSE_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 3) in vec2 extra;
uniform vec3 lamp, forward, right, up;
out vec3 world;
flat out float id;
void main() {
  world = position; id = extra.x;
  vec3 q = position - lamp;
  float w = dot(q, forward), n = .5, f = 4096.;
  gl_Position = vec4(dot(q, right), dot(q, up), (w * (f + n) - 2. * f * n) / (f - n), w);
}`
const LOOSE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 world;
flat in float id;
uniform vec3 lamp;
uniform float skip;
out vec4 color;
void main() {
  if (abs(id - skip) < .5) discard;
  float v = floor(clamp(length(world - lamp) / 4096., 0., 1.) * 65535. + .5);
  color = vec4(floor(v / 256.) / 255., mod(v, 256.) / 255., id / 255., 1.);
}`

// The sun's map: a parallel projection along the sun, keeping distance along it and identity.
const SUN_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 3) in vec2 extra;
uniform vec3 sunR, sunU, sunF;
uniform vec4 sunRect;
uniform float sunD0;
out float distance;
flat out float id;
void main() {
  id = extra.x;
  distance = (dot(position, sunF) - sunD0) / sunRect.w;
  vec2 uv = (vec2(dot(position, sunR), dot(position, sunU)) - sunRect.xy) / sunRect.z;
  gl_Position = vec4(uv * 2. - 1., distance * 2. - 1., 1.);
}`
const SUN_FRAGMENT = `#version 300 es
precision highp float;
in float distance;
flat in float id;
uniform float structureLayer;
out vec4 color;
void main() {
  float v = floor(clamp(distance, 0., 1.) * 65535. + .5);
  color = vec4(floor(v / 256.) / 255., mod(v, 256.) / 255., structureLayer > .5 ? 0. : id / 255., 1.);
}`

// Structure shadow masks, in the mask's pixels.
// Mask pixels to clip space with no flip: the mask's first row is the top of its rectangle, as it is read.
const DEVICE_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
uniform vec2 size;
void main() { gl_Position = vec4(position / size * 2. - 1., 0., 1.); }`
const MASK_FRAGMENT = `#version 300 es
precision highp float;
uniform float opacity;
out vec4 color;
void main() { color = vec4(opacity); }`

// The light in the air: the beam under each lamp and the glow at it, as today's 2D field shapes them, placed on the
// lamps' plane and kept out of structure's shadows.
const QUAD_VERTEX = `#version 300 es
layout(location = 0) in vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }`
const AIR_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec3 air;          // the lamp plane: scale, offset x, offset y
uniform vec4 lampA[${MAX_LAMPS}];
uniform vec4 lampB[${MAX_LAMPS}];
uniform int lampCount;
uniform highp sampler2DArray masks;
uniform vec4 maskRect, room;
uniform float beam, ambient;
uniform int mode;          // 0 the beam, 1 the glow
out vec4 color;
void main() {
  vec2 device = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 p = (device - air.yz) / air.x;
  vec3 haze = ${glslColor(AIR_LIGHT)};
  float inRoom = p.x >= room.x && p.y >= room.y && p.x <= room.z && p.y <= room.w ? 1. : 0.;
  float best = 0.;
  vec4 glow = vec4(0.);
  for (int i = 0; i < ${MAX_LAMPS}; i++) {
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
      float t = clamp((length(local) - 6.) / 50., 0., 1.);
      float radial = t < .4 ? 1. - 1.5 * t : .4 * (1. - t) / .6;
      float edge = clamp(interior * air.x + .5, 0., 1.);
      // Twice today's glow: against the darker night wall today's halo all but vanished.
      float strength = ${(2 * .18).toFixed(2)} * lampA[i].w * (1. - (ambient - .35) / .65);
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
  width: number; height: number
  fbo: WebGLFramebuffer; color: WebGLRenderbuffer; stencil: WebGLRenderbuffer
  array: WebGLTexture; resolve: WebGLFramebuffer
}
interface LooseTarget { array: WebGLTexture; depth: WebGLRenderbuffer; fbo: WebGLFramebuffer; layers: number }
interface SunTarget { array: WebGLTexture; depth: WebGLRenderbuffer; fbo: WebGLFramebuffer }

const LIGHT_UNIFORMS = ['lampA', 'lampB', 'lampCount', 'masks', 'loose', 'maskRect', 'room', 'ambient', 'day', 'region', 'regionOn', 'sunMap', 'sunR', 'sunU', 'sunF', 'sunRect', 'sunD0']

export class Gl3D {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private gl: WebGL2RenderingContext
  private flat: Program
  private cover: Program
  private mesh: Program
  private looseProgram: Program
  private maskProgram: Program
  private airProgram: Program
  private target?: Target
  private maskTarget?: MaskTarget
  private looseTarget?: LooseTarget
  private sunTarget?: SunTarget
  private sunProgram: Program
  private stream: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private pairs: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private quad: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private structure: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject; revision: number }
  private looseMesh: { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }
  private uploads = new Map<Scene, { buffer: WebGLBuffer; vao: WebGLVertexArrayObject }>()
  private textures = new Map<object, { texture: WebGLTexture; used: number; repeat: boolean; smooth: boolean }>()
  private frame = 0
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
    this.gl = gl
    this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
    const planeUniforms = ['size', 'plane', 'planeDepth', 'light', 'surface', ...LIGHT_UNIFORMS]
    this.flat = this.program(FLAT_VERTEX, FLAT_FRAGMENT, [...planeUniforms, 'paint', 'image', 'placement'])
    this.cover = this.program(FLAT_VERTEX, COVER_FRAGMENT, [...planeUniforms, 'coverage', 'tone'])
    this.mesh = this.program(MESH_VERTEX, MESH_FRAGMENT, ['vanishing', 'view', 'size', 'zoom', 'roundCut', 'roundPlay', 'roundWall', 'meshShare', 'meshWedge', ...LIGHT_UNIFORMS])
    this.looseProgram = this.program(LOOSE_VERTEX, LOOSE_FRAGMENT, ['lamp', 'forward', 'right', 'up', 'skip'])
    this.maskProgram = this.program(DEVICE_VERTEX, MASK_FRAGMENT, ['size', 'opacity'])
    this.sunProgram = this.program(SUN_VERTEX, SUN_FRAGMENT, ['sunR', 'sunU', 'sunF', 'sunRect', 'sunD0', 'structureLayer'])
    this.airProgram = this.program(QUAD_VERTEX, AIR_FRAGMENT, ['size', 'air', 'lampA', 'lampB', 'lampCount', 'masks', 'maskRect', 'room', 'beam', 'ambient', 'mode'])
    this.stream = this.flatArray()
    const pairs = () => {
      const stream = { buffer: gl.createBuffer()!, vao: gl.createVertexArray()! }
      gl.bindVertexArray(stream.vao); gl.bindBuffer(gl.ARRAY_BUFFER, stream.buffer)
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0)
      return stream
    }
    this.pairs = pairs()
    this.quad = pairs()
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW)
    this.structure = { ...this.meshArray(), revision: -1 }
    this.looseMesh = this.meshArray()
    gl.bindVertexArray(null)
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.uploads.clear(); this.textures.clear(); this.target = undefined; this.maskTarget = undefined; this.looseTarget = undefined; this.sunTarget = undefined },
      { signal: this.listening.signal })
  }

  private program(vertexSource: string, fragmentSource: string, names: string[]): Program {
    const gl = this.gl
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
    const t = this.target, m = this.maskTarget, l = this.looseTarget
    return (t ? t.width * t.height * (this.samples * 8 + 1) : 0) + (m ? m.width * m.height * (this.samples * 2 + MAX_LAMPS) : 0)
      + (l ? LOOSE_SIZE * LOOSE_SIZE * (l.layers * 4 + 2) : 0) + (this.sunTarget ? SUN_SIZE * SUN_SIZE * 10 : 0)
  }

  private framebuffer(attach: () => void) {
    const gl = this.gl, fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); attach()
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('3D frame target is incomplete.')
    return fbo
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
    const color = this.storage(gl.RGBA8, width, height), depthStencil = this.storage(gl.DEPTH24_STENCIL8, width, height)
    const fbo = this.framebuffer(() => {
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depthStencil)
    })
    const coverage = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, coverage); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, width, height)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    const coverageFbo = this.framebuffer(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, coverage, 0))
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.target = { width, height, fbo, color, depthStencil, coverageFbo, coverage }
    return this.target
  }
  private releaseTarget() {
    const gl = this.gl, t = this.target
    if (!t) return
    gl.deleteFramebuffer(t.fbo); gl.deleteFramebuffer(t.coverageFbo); gl.deleteRenderbuffer(t.color); gl.deleteRenderbuffer(t.depthStencil); gl.deleteTexture(t.coverage)
    this.target = undefined
  }

  private masks(width: number, height: number): MaskTarget {
    const gl = this.gl, m = this.maskTarget
    if (m?.width === width && m.height === height) return m
    if (m) { gl.deleteFramebuffer(m.fbo); gl.deleteFramebuffer(m.resolve); gl.deleteRenderbuffer(m.color); gl.deleteRenderbuffer(m.stencil); gl.deleteTexture(m.array) }
    const color = this.storage(gl.R8, width, height), stencil = this.storage(gl.STENCIL_INDEX8, width, height)
    const fbo = this.framebuffer(() => {
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, stencil)
    })
    const array = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, width, height, MAX_LAMPS)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
    const resolve = gl.createFramebuffer()!
    this.maskTarget = { width, height, fbo, color, stencil, array, resolve }
    return this.maskTarget
  }

  private looseMaps(): LooseTarget {
    const gl = this.gl
    if (this.looseTarget) return this.looseTarget
    const layers = MAX_LAMPS * 6, array = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, LOOSE_SIZE, LOOSE_SIZE, layers)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
    const depth = this.storage(gl.DEPTH_COMPONENT16, LOOSE_SIZE, LOOSE_SIZE, 0)
    const fbo = gl.createFramebuffer()!
    this.looseTarget = { array, depth, fbo, layers }
    return this.looseTarget
  }

  private sunMaps(): SunTarget {
    const gl = this.gl
    if (this.sunTarget) return this.sunTarget
    const array = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, SUN_SIZE, SUN_SIZE, 2)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
    const depth = this.storage(gl.DEPTH_COMPONENT24, SUN_SIZE, SUN_SIZE, 0)
    this.sunTarget = { array, depth, fbo: gl.createFramebuffer()! }
    return this.sunTarget
  }
  private sunUniforms(u: Program['uniforms']) {
    const gl = this.gl, sun = this.plan.sun
    if (!sun || u.sunR === undefined) return
    gl.uniform3f(u.sunR, sun.right[0], sun.right[1], sun.right[2]); gl.uniform3f(u.sunU, sun.up[0], sun.up[1], sun.up[2])
    gl.uniform3f(u.sunF, sun.forward[0], sun.forward[1], sun.forward[2])
    gl.uniform4f(u.sunRect, sun.u0, sun.v0, sun.side, sun.d1 - sun.d0); gl.uniform1f(u.sunD0, sun.d0)
  }
  /** The sun's map: structure into one layer, the loose things that cast into the other. */
  private drawSun(t: SunTarget) {
    const gl = this.gl, plan = this.plan, p = this.sunProgram
    gl.useProgram(p.program)
    this.sunUniforms(p.uniforms)
    gl.viewport(0, 0, SUN_SIZE, SUN_SIZE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth)
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true)
    for (const layer of [0, 1]) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.array, 0, layer)
      gl.clearColor(1, 1, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform1f(p.uniforms.structureLayer, layer === 0 ? 1 : 0)
      if (layer === 0) { gl.bindVertexArray(this.structure.vao); gl.drawArrays(gl.TRIANGLES, 0, plan.sunStructure) }
      else if (plan.casters.count) { gl.bindVertexArray(this.looseMesh.vao); gl.drawArrays(gl.TRIANGLES, plan.casters.first, plan.casters.count) }
    }
    gl.bindVertexArray(null)
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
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

  private texture(paint: TexturePaint) {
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
    } else if (this.current.texture !== entry.texture) { gl.bindTexture(gl.TEXTURE_2D, entry.texture); this.current.texture = entry.texture }
    entry.used = this.frame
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
    const target = this.resize(view.width, view.height)
    this.frame++
    if (this.frame % 120 === 0) this.sweepTextures()
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND)
    gl.depthMask(false); gl.colorMask(true, true, true, true)

    if (plan.structure && plan.structureRevision !== this.structure.revision) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.structure.buffer); gl.bufferData(gl.ARRAY_BUFFER, plan.structure, gl.STATIC_DRAW)
      this.structure.revision = plan.structureRevision
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.looseMesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, plan.loose, gl.STREAM_DRAW)

    const masks = this.masks(plan.mask.width, plan.mask.height)
    this.drawMasks(masks)
    const loose = plan.lamps.length && plan.casters.count ? this.looseMaps() : undefined
    if (loose) this.drawLoose(loose)
    const sun = plan.sun ? this.sunMaps() : undefined
    if (sun) this.drawSun(sun)

    // The world.
    gl.viewport(0, 0, view.width, view.height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    gl.stencilMask(0xff); gl.depthMask(true)
    gl.clearColor(0, 0, 0, 1); gl.clearStencil(0); gl.clearDepth(1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
    gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, masks.array)
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, loose?.array ?? null)
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, sun?.array ?? null)
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, plan.region ? this.regionTexture(plan.region) : null)
    gl.activeTexture(gl.TEXTURE0)
    this.current = { program: null, paint: -1, texture: null, placement: null, light: '', plane: -2 }
    gl.bindVertexArray(this.stream.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.stream.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, plan.vertices, gl.STREAM_DRAW)
    this.passes(plan.passes, plan.textures, target, 0, null, undefined, scenes, this.stream.vao, !!loose)
    gl.bindVertexArray(null)
    gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false)
    for (const unit of [4, 3, 2, 1, 0]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null) }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.blitFramebuffer(0, 0, view.width, view.height, 0, 0, view.width, view.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Each lamp's structure shadows into its layer of the mask, multisampled then resolved. */
  private drawMasks(m: MaskTarget) {
    const gl = this.gl, plan = this.plan, mask = this.maskProgram
    gl.viewport(0, 0, m.width, m.height)
    gl.bindVertexArray(this.pairs.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pairs.buffer)
    gl.useProgram(mask.program); gl.uniform2f(mask.uniforms.size, m.width, m.height)
    for (const [i, lamp] of plan.lamps.entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo)
      gl.colorMask(true, true, true, true); gl.stencilMask(0xff); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
      if (lamp.batches.length) {
        gl.bufferData(gl.ARRAY_BUFFER, lamp.vertices, gl.STREAM_DRAW)
        gl.enable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        let stamp = 0
        for (const batch of lamp.batches) {
          if (++stamp === 256) { gl.clear(gl.STENCIL_BUFFER_BIT); stamp = 1 }
          gl.colorMask(false, false, false, false)
          gl.stencilFunc(gl.ALWAYS, stamp, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
          gl.drawArrays(gl.TRIANGLES, batch.start, batch.shadows)
          if (batch.bodies) { gl.stencilFunc(gl.ALWAYS, 0, 0xff); gl.drawArrays(gl.TRIANGLES, batch.start + batch.shadows, batch.bodies) }
          gl.colorMask(true, true, true, true); gl.stencilFunc(gl.EQUAL, stamp, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
          gl.uniform1f(mask.uniforms.opacity, batch.opacity); gl.drawArrays(gl.TRIANGLES, 0, 6)
        }
        gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND)
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.resolve)
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, m.array, 0, i)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.fbo)
      gl.blitFramebuffer(0, 0, m.width, m.height, 0, 0, m.width, m.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Each lamp's loose map: six faces of distance and identity to the nearest loose thing. */
  private drawLoose(l: LooseTarget) {
    const gl = this.gl, plan = this.plan, p = this.looseProgram, u = p.uniforms
    gl.useProgram(p.program)
    gl.bindVertexArray(this.looseMesh.vao)
    gl.viewport(0, 0, LOOSE_SIZE, LOOSE_SIZE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, l.depth)
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true)
    for (const [i, lamp] of plan.lamps.entries()) {
      gl.uniform3f(u.lamp, lamp.x, lamp.y, lamp.z); gl.uniform1f(u.skip, lamp.fixture)
      for (let face = 0; face < 6; face++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, l.array, 0, i * 6 + face)
        gl.clearColor(1, 1, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        const [f, r, up] = FACES[face]
        gl.uniform3f(u.forward, f[0], f[1], f[2]); gl.uniform3f(u.right, r[0], r[1], r[2]); gl.uniform3f(u.up, up[0], up[1], up[2])
        const skip = lamp.wallCasters ? 0 : plan.wallCasters
        gl.drawArrays(gl.TRIANGLES, plan.casters.first + skip, plan.casters.count - skip)
      }
    }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  private region?: { texture: WebGLTexture; revision: number }
  /** The lighting regions' field, uploaded when it changes. */
  private regionTexture(field: NonNullable<Frame3DPlan['region']>) {
    const gl = this.gl
    const region = this.region ??= { texture: gl.createTexture()!, revision: -1 }
    gl.bindTexture(gl.TEXTURE_2D, region.texture)
    if (region.revision !== field.revision) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field.source)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      region.revision = field.revision
    }
    return region.texture
  }

  private lightUniforms(u: Program['uniforms'], hasLoose: boolean) {
    const gl = this.gl, plan = this.plan, a: number[] = [], b: number[] = []
    for (const lamp of plan.lamps) { a.push(lamp.x, lamp.y, lamp.z, lamp.fade); b.push(lamp.aimX, lamp.aimY, lamp.halfAngle, hasLoose ? 1 : 0) }
    while (a.length < MAX_LAMPS * 4) { a.push(0, 0, 0, 0); b.push(1, 0, 0, 0) }
    gl.uniform4fv(u.lampA, a); gl.uniform4fv(u.lampB, b); gl.uniform1i(u.lampCount, plan.lamps.length)
    gl.uniform1i(u.masks, 1); if (u.loose !== undefined) gl.uniform1i(u.loose, 2); if (u.sunMap !== undefined) gl.uniform1i(u.sunMap, 3)
    if (u.region !== undefined) { gl.uniform1i(u.region, 4); gl.uniform1f(u.regionOn, plan.region ? 1 : 0) }
    this.sunUniforms(u)
    gl.uniform4f(u.maskRect, plan.mask.x, plan.mask.y, plan.mask.w, plan.mask.h)
    gl.uniform4f(u.room, ...plan.room)
    gl.uniform1f(u.ambient, plan.ambient)
    if (u.day !== undefined) gl.uniform1f(u.day, plan.day ? 1 : 0)
  }

  private useProgram(p: Program, hasLoose: boolean) {
    const gl = this.gl
    if (this.current.program === p.program) return false
    gl.useProgram(p.program); this.current.program = p.program
    const u = p.uniforms, view = this.view
    gl.uniform2f(u.size, view.width, view.height)
    this.lightUniforms(u, hasLoose)
    this.current.light = ''; this.current.paint = -1; this.current.placement = null; this.current.plane = -2
    return true
  }
  private setPlane(p: Program, index: number | undefined) {
    const key = index ?? -1
    if (this.current.plane === key) return
    this.current.plane = key
    const plane = index === undefined ? undefined : this.plan.planes[index]
    const u = p.uniforms, gl = this.gl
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
  private useFlat(paint: number, textures: readonly TexturePaint[], texture: number, light: Light | null, plane: number | undefined, hasLoose: boolean) {
    const gl = this.gl, u = this.flat.uniforms, current = this.current
    this.useProgram(this.flat, hasLoose)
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
  private draw(range: { first: number; count: number }) { if (range.count) this.gl.drawArrays(this.gl.TRIANGLES, range.first, range.count) }

  /** Colour passes test and write depth; stencil-only passes do neither. */
  private depth(on: boolean) {
    const gl = this.gl
    if (on) { gl.enable(gl.DEPTH_TEST); gl.depthMask(true) } else { gl.disable(gl.DEPTH_TEST); gl.depthMask(false) }
  }
  private wind(range: { first: number; count: number }, depth: number, evenOdd: boolean) {
    const gl = this.gl
    gl.colorMask(false, false, false, false); this.depth(false)
    gl.stencilFunc(gl.EQUAL, depth << 4, 0xf0)
    if (evenOdd) { gl.stencilMask(0x01); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT) }
    else {
      gl.stencilMask(0x0f)
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP)
    }
    this.draw(range)
    gl.colorMask(true, true, true, true); this.depth(true)
  }

  private passes(passes: readonly Pass[], textures: readonly TexturePaint[], target: Target, depthOffset: number, inherited: Light | null, inheritedPlane: number | undefined,
    scenes: ReadonlyMap<string, Scene>, vao: WebGLVertexArrayObject, hasLoose: boolean) {
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i]
      const plane = 'plane' in pass && pass.plane !== undefined ? pass.plane : inheritedPlane
      if (pass.kind === 'scene') {
        const scene = scenes.get(pass.name)
        if (!scene) continue
        const uploaded = this.upload(scene)
        this.gl.bindVertexArray(uploaded.vao)
        this.passes(scene.passes, scene.textures, target, depthOffset + pass.depth, pass.light ?? inherited, plane, scenes, uploaded.vao, hasLoose)
        this.gl.bindVertexArray(vao)
        continue
      }
      if (pass.kind === 'effect') { this.air(pass.name, depthOffset + pass.depth, vao); continue }
      if (pass.kind === 'mesh') { this.drawMesh(pass.name, depthOffset + pass.depth, vao, hasLoose); continue }
      this.pass(pass, textures, target, depthOffset, inherited, plane, hasLoose)
    }
  }

  /** The light in the air over the whole view: the beam under the lamps, or their glow. */
  private air(name: 'beam' | 'unbeam' | 'glow', depth: number, vao: WebGLVertexArrayObject) {
    const plan = this.plan
    if (name === 'unbeam' || !plan.lamps.length || plan.day || (name === 'beam' && plan.beam <= 0)) return
    const gl = this.gl, { program, uniforms: u } = this.airProgram
    gl.useProgram(program); this.current.program = program
    gl.uniform2f(u.size, this.view.width, this.view.height); gl.uniform3f(u.air, plan.air.scale, plan.air.e, plan.air.f)
    this.lightUniforms(u, false)
    gl.uniform1f(u.beam, plan.beam); gl.uniform1f(u.ambient, plan.lampAmbient); gl.uniform1i(u.mode, name === 'glow' ? 1 : 0)
    this.depth(false)
    gl.stencilMask(0); gl.stencilFunc(gl.EQUAL, depth << 4, 0xf0); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
    gl.bindVertexArray(this.quad.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(vao)
    this.depth(true)
  }

  private drawMesh(name: string, depth: number, vao: WebGLVertexArrayObject, hasLoose: boolean) {
    const plan = this.plan, mesh = plan.meshes.get(name)
    if (!mesh || !mesh.range.count) return
    const gl = this.gl, p = this.mesh, u = p.uniforms
    this.useProgram(p, hasLoose)
    gl.uniform2f(u.vanishing, plan.vanishing.x, plan.vanishing.y); gl.uniform2f(u.view, this.view.x, this.view.y); gl.uniform1f(u.zoom, this.view.zoom)
    gl.uniform2f(u.roundCut, plan.rounding.cut[0], plan.rounding.cut[1]); gl.uniform2f(u.roundPlay, plan.rounding.play[0], plan.rounding.play[1])
    gl.uniform2f(u.roundWall, plan.rounding.wall[0], plan.rounding.wall[1])
    gl.uniform1f(u.meshShare, mesh.share ?? SOLID_SHARE); gl.uniform1f(u.meshWedge, mesh.wedge ? 1 : 0)
    this.depth(true); if (mesh.depthAlways) gl.depthFunc(gl.ALWAYS); if (mesh.glass) gl.depthMask(false)
    gl.stencilMask(0); gl.stencilFunc(gl.EQUAL, depth << 4, 0xf0); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
    gl.bindVertexArray(mesh.buffer === 'structure' ? this.structure.vao : this.looseMesh.vao)
    gl.drawArrays(gl.TRIANGLES, mesh.range.first, mesh.range.count)
    gl.bindVertexArray(vao)
    if (mesh.depthAlways) gl.depthFunc(gl.LEQUAL)
  }

  private pass(pass: Exclude<Pass, { kind: 'scene' | 'effect' | 'mesh' }>, textures: readonly TexturePaint[], target: Target, offset: number, inherited: Light | null,
    plane: number | undefined, hasLoose: boolean) {
    const gl = this.gl, view = this.view
    const light = 'light' in pass ? pass.light ?? inherited : inherited
    const depth = pass.depth + offset
    switch (pass.kind) {
      case 'direct':
        this.useFlat(0, textures, pass.texture, light, plane, hasLoose)
        gl.stencilMask(0); gl.stencilFunc(gl.EQUAL, depth << 4, 0xf0); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
        this.draw(pass.draw)
        break
      case 'stencil-fill':
        this.useFlat(0, textures, pass.texture, light, plane, hasLoose)
        this.wind(pass.wind, depth, pass.evenOdd)
        gl.stencilMask(0x0f); gl.stencilFunc(gl.NOTEQUAL, 0, 0x0f); gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
        // A sample the winding counted but the depth test refuses keeps its count: clear it either way.
        gl.stencilOpSeparate(gl.FRONT_AND_BACK, gl.KEEP, gl.ZERO, gl.ZERO)
        this.draw(pass.cover)
        break
      case 'stroke-once':
        this.useFlat(0, textures, pass.texture, light, plane, hasLoose)
        gl.stencilMask(0x0f); gl.stencilFunc(gl.EQUAL, depth << 4, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR)
        this.draw(pass.draw)
        gl.colorMask(false, false, false, false); this.depth(false)
        gl.stencilFunc(gl.NOTEQUAL, 0, 0x0f); gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
        this.draw(pass.draw)
        gl.colorMask(true, true, true, true); this.depth(true)
        break
      case 'thin-max': {
        const p = plane === undefined ? undefined : this.plan.planes[plane]
        const scale = p?.scale ?? view.zoom, e = p?.e ?? -view.x * view.zoom, f = p?.f ?? -view.y * view.zoom
        const x0 = Math.max(0, Math.floor(pass.box.x0 * scale + e)), y0 = Math.max(0, Math.floor(pass.box.y0 * scale + f))
        const x1 = Math.min(view.width, Math.ceil(pass.box.x1 * scale + e)), y1 = Math.min(view.height, Math.ceil(pass.box.y1 * scale + f))
        if (x1 <= x0 || y1 <= y0) break
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.coverageFbo)
        gl.disable(gl.STENCIL_TEST); this.depth(false); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, view.height - y1, x1 - x0, y1 - y0)
        gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE)
        gl.bindTexture(gl.TEXTURE_2D, null); this.current.texture = null
        this.useFlat(2, textures, -1, light, plane, hasLoose)
        this.draw(pass.draw)
        gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.enable(gl.STENCIL_TEST); this.depth(true)
        this.useProgram(this.cover, hasLoose)
        this.setPlane(this.cover, plane)
        this.setLight(this.cover, light)
        gl.uniform4f(this.cover.uniforms.tone, ...pass.color)
        gl.bindTexture(gl.TEXTURE_2D, target.coverage); gl.uniform1i(this.cover.uniforms.coverage, 0); this.current.texture = target.coverage
        gl.stencilMask(0); gl.stencilFunc(gl.EQUAL, depth << 4, 0xf0); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
        this.draw(pass.cover)
        gl.bindTexture(gl.TEXTURE_2D, null); this.current.texture = null
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.coverageFbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
        gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
        break
      }
      case 'clip':
        this.useFlat(0, textures, -1, light, plane, hasLoose)
        this.wind(pass.wind, depth, pass.evenOdd)
        gl.colorMask(false, false, false, false); this.depth(false)
        gl.stencilMask(0xff); gl.stencilFunc(gl.NOTEQUAL, (depth + 1) << 4, 0x0f); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        this.draw(pass.cover)
        gl.colorMask(true, true, true, true); this.depth(true)
        break
      case 'unclip':
        this.useFlat(0, textures, -1, light, plane, hasLoose)
        gl.colorMask(false, false, false, false); this.depth(false)
        gl.stencilMask(0xf0); gl.stencilFunc(gl.LESS, depth << 4, 0xf0); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        this.draw(pass.cover)
        gl.colorMask(true, true, true, true); this.depth(true)
        break
    }
  }

  dispose() {
    this.listening.abort()
    if (this.lost || this.gl.isContextLost()) return
    const gl = this.gl
    for (const scene of [...this.uploads.keys()]) this.forget(scene)
    for (const entry of this.textures.values()) gl.deleteTexture(entry.texture)
    this.textures.clear()
    this.releaseTarget()
    const m = this.maskTarget
    if (m) { gl.deleteFramebuffer(m.fbo); gl.deleteFramebuffer(m.resolve); gl.deleteRenderbuffer(m.color); gl.deleteRenderbuffer(m.stencil); gl.deleteTexture(m.array) }
    const l = this.looseTarget
    if (l) { gl.deleteTexture(l.array); gl.deleteRenderbuffer(l.depth); gl.deleteFramebuffer(l.fbo) }
    const t = this.sunTarget
    if (t) { gl.deleteTexture(t.array); gl.deleteRenderbuffer(t.depth); gl.deleteFramebuffer(t.fbo) }
    if (this.region) gl.deleteTexture(this.region.texture)
    for (const { buffer, vao } of [this.stream, this.pairs, this.quad, this.structure, this.looseMesh]) { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao) }
    for (const { program } of [this.flat, this.cover, this.mesh, this.looseProgram, this.maskProgram, this.airProgram, this.sunProgram]) gl.deleteProgram(program)
  }
}

/** The depth buffer's value for a plane at `z` (space.ts depthOf, in normalized device coordinates). */
function depthNdc(z: number) {
  const n = LENS - DEPTH_RANGE, f = LENS + DEPTH_RANGE, d = LENS + z
  return (f + n) / (f - n) - 2 * f * n / ((f - n) * d)
}
