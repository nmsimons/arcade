import { cascadeInner } from './runs.ts'
import { radii } from './shadowAtlas.ts'
import { treeLevels, treeModel, treeSteps, treeSlide, treeStride } from './treeModels.ts'

// Each pass keeps its own short list of trees, by species and shape. A tree
// beside the pilot casts into the fine shadow maps only, and one across the
// valley is drawn in colour without visiting any of them.
export const treeStrideInstance = 6 // root xyz, scale, bank cover, foreground selection
const species = 3
export const forestPasses = ['color', 'reflection', 'close', ...radii.map((_, i) => i), 'ridge'] as const
export type ForestPass = (typeof forestPasses)[number]

// The wider maps cannot resolve a notch between two boughs. Give each one the
// simplest shape whose shadow falls on the same texels, 14 cm and 42 cm wide.
// It never follows the camera, so a shadow cannot change as the view does.
export const cascadeLevel = [0, 0, 1, 3] as const

// Join the corners of other casters that are closer than a texel.
export const cascadeJoints = [-1, -1, 0, 1] as const
// Ripples smear a reflection over many pixels. Treat its trees as half as tall
// as they are drawn. A round crown keeps its outline in the last shape.
export const reflectionLevel = [2, 2, 3] as const, reflectionScale = .35

export function castsInto(level: number, reach: number, margin: number) {
  return reach - margin <= radii[level] && reach + margin >= cascadeInner[level]
}

type List = { length: number; data: Float32Array; start: number }

export function forestLists() {
  // One flat array of lists. This runs several times for every tree in view.
  const lists = forestPasses.flatMap(() => Array.from({ length: species * treeLevels },
    (): List => ({ length: 0, data: new Float32Array(64 * treeStrideInstance), start: 0 })))
  const offsets = new Map<ForestPass, number>(forestPasses.map((pass, i) => [pass, i * species * treeLevels]))
  const at = (pass: ForestPass) => typeof pass === 'number' ? (pass + 3) * species * treeLevels : offsets.get(pass)!
  let staging = new Float32Array(0)
  function push(pass: ForestPass, kind: number, level: number, x: number, y: number, z: number, scale: number, cover = 0, selected = 0) {
    const list = lists[at(pass) + kind * treeLevels + level]
    const { length } = list
    let { data } = list
    if (length === data.length) {
      const larger = new Float32Array(length * 2)
      larger.set(data)
      data = list.data = larger
    }
    data[length] = x
    data[length + 1] = y
    data[length + 2] = z
    data[length + 3] = scale
    data[length + 4] = cover
    data[length + 5] = selected
    list.length = length + treeStrideInstance
  }
  return {
    push,
    clear() {
      for (const list of lists) list.length = 0
    },
    copy(pass: ForestPass, kind: number, level: number, source: Float32Array, i: number) {
      push(pass, kind, level, source[i], source[i + 1], source[i + 2], source[i + 3], source[i + 4], source[i + 5])
    },
    list(pass: ForestPass, kind: number, level: number) {
      return lists[at(pass) + kind * treeLevels + level]
    },
    // One upload for the whole frame. The starts are in floats.
    pack() {
      let size = 0
      for (const list of lists) size += list.length
      if (staging.length < size) staging = new Float32Array(Math.max(size, staging.length * 2))
      let offset = 0
      for (const list of lists) {
        list.start = offset
        if (list.length) staging.set(list.data.subarray(0, list.length), offset)
        offset += list.length
      }
      return staging.subarray(0, size)
    },
  }
}

// Reuse the shared corners of each bough, in every shape of the species.
export function packSpecies(kind: number) {
  const byVertex = new Map<string, number>()
  const vertices: number[] = [], indices: number[] = []
  const levels = Array.from({ length: treeLevels }, (_, level) => {
    const first = indices.length
    const data = treeModel(kind, level)
    for (let i = 0; i < data.length; i += treeStride) {
      const vertex = data.subarray(i, i + treeStride)
      const key = vertex.join(',')
      let index = byVertex.get(key)
      if (index === undefined) {
        index = vertices.length / treeStride
        vertices.push(...vertex)
        byVertex.set(key, index)
      }
      indices.push(index)
    }
    return { first, count: indices.length - first }
  })
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), levels }
}

// Match treeSize and treeMorph on the GPU, so the swap between two shapes
// always lands on the same corners.
export const treeSlider = `
layout(location=5) in vec4 nextShape;
uniform vec4 treeEye; // eye over focal length, and the inverse focal length
uniform vec2 treeSize; // art pixels per metre at the focus, size of the swap
float treeSlide(vec4 tree){
  if(treeSize.y<=0.)return 0.;
  float size=treeSize.x*8.*tree.w/max(.001,length(tree.xyz*treeEye.w-treeEye.xyz));
  return smoothstep(0.,1.,(treeSize.y*${treeSlide}-size)/(treeSize.y*${(treeSlide - 1.01).toFixed(4)}));
}
`
export const slideStep = (kind: number, level: number, pass: ForestPass = 'color') =>
  pass === 'color' || pass === 'ridge' || pass === 'reflection' ? treeSteps[kind][level] ?? 0 : 0
