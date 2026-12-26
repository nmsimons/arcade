import type { Aircraft } from './aircraft.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'
import type { Part } from './foreground.ts'
import type { View } from './view.ts'

export type Tile = Mesh & { facades?: Map<object, [number, number]> }
export type Rooms = {
  cut?: {
    lot: import('./buildings/inventory.ts').Lot
    ladders?: import('./access.ts').Line[]
    mesh: Mesh
    inspect?(): { mesh: Mesh; lights: Float32Array }
    landing?: { mesh: Mesh; opacity: number }
    onRoof(x: number, y: number, z: number): boolean
  }
  readonly showing?: Rooms['cut']
  readonly openings: ReadonlyMap<object, { readonly entrance: { mesh: Mesh } }>
  readonly canopy?: { target: Point; part: Part; data: number[]; amount: number }
  name: string
  level: number
  open: boolean
  entranceClearance?: number
  focus: number
  interior: number
  enclosed: number
  framing: number
  contains(x: number, y: number, z: number, storey?: number): boolean
  guide(x: number, y: number, input: { x: number; y: number }, patient?: boolean): { x: number; y: number; facing?: number }
  carryRoom?(f: Flight, x: number, y: number, yaw: number): number
  update(f: Flight, dt: number): void
  resume?(f: Flight, level: number): void
  surface(x: number, y: number): number | null | undefined
  draw(m: LiveMesh, f: Flight, view?: View, roomsOnly?: boolean): void
}

// Doors, occupants and roof gear must agree on which side of the
// doorway dissolve is being drawn, even while the yard is in view.
export function exposedLot(rooms?: Rooms, view?: View, roomsOnly = false) {
  if (roomsOnly || view?.cutaway || view?.firstPerson || rooms?.interior === 1) return rooms?.showing?.lot
}

export type Tree = { x: number; y: number; z: number; h: number; kind: number }
export type Site = { x: number; y: number; z: number; name: string; surface?: 'roof' | 'grass' | 'gravel'; corners?: boolean }
// Ground-plan half extents, absolute top, and optional local forward axis.
export type SolidVisitor = (x: number, y: number, w: number, d: number, top: number, c?: number, s?: number) => void
export type StaticVehicle = { x: number; y: number; z: number; paint: number; glass?: Mesh }
export type Survey = {
  training?: boolean
  aircraft?: Aircraft
  nearbySolids?: (x: number, y: number, visit: SolidVisitor, z: number) => void
  // The underside of low eaves within a shoulder's width.
  overhead?: (x: number, y: number) => number | undefined
  parked?: StaticVehicle[]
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
  // A pilot can stand on individual parts of an aircraft obstruction.
  walkingDeck?: (x: number, y: number) => number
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
