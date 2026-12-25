import { dock, truckStand } from './blackwood.ts'

// Where the SUV pulls up at each place on the road, clear of the
// landing pad. Remote landings have no road and no entry here.
export const roadStops: Record<string, { x: number; y: number; z: number; where: string }> = {
  Riverside: { x: 10.6, y: 8.6, z: 0, where: 'Dispatch' },
  'Mill yard': { x: 8, y: -58, z: 0, where: 'Mill lane' },
  'East field': { x: 94, y: 5, z: 0, where: 'Roadside' },
  Stockyard: { x: 31, y: 111, z: 0, where: 'Roadside' },
  'Town green': { x: 362, y: 119, z: 0, where: 'Main street' },
  'Dam works': { x: -664, y: 62, z: 0, where: 'Hydro lane' },
  'Logging camp': { x: 24, y: -476, z: 0, where: 'Turning circle' },
  'South muster': { x: 32, y: 502, z: 0, where: 'Roadside' },
  'Canyon camp': { x: 602, y: 61, z: 0, where: 'End of the road' },
  'Freight depot': { x: truckStand.x - 3, y: dock.y, z: 0, where: 'Loading dock' },
}
