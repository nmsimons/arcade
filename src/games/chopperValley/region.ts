import type { Aircraft } from './aircraft.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight } from './flight.ts'

export type Tile = Mesh & { facades?: Map<object, [number, number]> }
export type Rooms = {
  cut?: {
    lot: { x: number; y: number }
    mesh: Mesh
    landing?: { mesh: Mesh; opacity: number }
    onRoof(x: number, y: number, z: number): boolean
  }
  showing?: Rooms['cut']
  reveal?(f: Flight, view: import('./view.ts').View, transparency?: number): number
  name: string
  level: number
  open: boolean
  focus: number
  enclosed: number
  framing: number
  contains(x: number, y: number, z: number): boolean
  guide(x: number, y: number, input: { x: number; y: number }): { x: number; y: number }
  update(f: Flight, dt: number): void
  resume?(f: Flight, level: number): void
  surface(x: number, y: number): number | null | undefined
  draw(m: LiveMesh, f: Flight, view?: import('./view.ts').View, roomsOnly?: boolean): void
}

export type Tree = { x: number; y: number; z: number; h: number; kind: number }
export type Site = { x: number; y: number; z: number; name: string; surface?: 'roof' | 'grass' | 'gravel'; corners?: boolean }
// Ground-plan half extents, absolute top, and optional local forward axis.
export type SolidVisitor = (x: number, y: number, w: number, d: number, top: number, c?: number, s?: number) => void
export type Survey = {
  training?: boolean
  aircraft?: Aircraft
  nearbySolids?: (x: number, y: number, visit: SolidVisitor) => void
  parked?: { x: number; y: number; z: number; paint: number }[]
  pastures: import('./wildlife.ts').Pasture[]
  rooms?: () => Rooms
  name: string
  boundary: number
  ceiling: number
  pads: Site[]
  footing?: (x: number, y: number, z: number) => 'grass' | 'gravel' | 'tread' | 'metal'
  riverDistance?: (x: number, y: number) => number
  ground: (x: number, y: number, fromZ?: number) => number
  terrainHeight: (x: number, y: number) => number
  walkingBarrier?: (x: number, y: number, margin: number) => number
  obstruction: (x: number, y: number, margin: number) => number
  nearbyTrees: (x: number, y: number) => Tree[]
}
export type Region = Survey & {
  tileSize: number
  tile: (i: number, j: number) => Tile
  grove: (i: number, j: number) => Tree[]
  chart: (c: CanvasRenderingContext2D, zoom: number) => void
}
