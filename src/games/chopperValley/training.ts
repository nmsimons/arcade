import type { Flight } from './flight.ts'
import { stand } from './footwork.ts'
import { climbingWall, practiceCar, swings } from './gym.ts'
import { ridge } from './practiceRidge.ts'
import { walkingHeight } from './valley.ts'

const south = Math.PI / 2
// Each pin is a reset point for the pilot. The aircraft remains on its
// own pad, so a restart halfway through the yard never lands it on a rope.
export const stations = [
  { id: 'start-line', name: 'Start line', x: practiceCar.x, y: 12.25, z: 0, yaw: south,
    note: 'Run at the wagon, vault the boxes and climb the tower. The helicopter and pickup stay on the apron.' },
  { id: 'wall', name: 'Climbing wall', x: climbingWall.x, y: 18.8, z: 0, yaw: south,
    note: 'Jump onto the holds. Move sideways to change routes or leap for a higher grip.' },
  { id: 'ropes', name: 'Swing course', x: swings[0].x, y: 24.04, z: 3.38, yaw: south,
    note: 'Jump from the high deck to catch the first rope. Swing across to the next line and land on the far platform.' },
  { id: 'ridge', name: 'Scramble ridge', x: ridge.x + 0.8, y: 45, z: 0, yaw: -south,
    note: 'Run at the ridge and keep moving uphill to scramble over the rock. Try backing down the steeper side.' },
  { id: 'pickup', name: 'Pickup', x: 10.6, y: 6.92, z: 0, yaw: south,
    note: 'Start beside the driver’s door. The road to the east crosses the bridge to the mill.' },
  { id: 'helipad', name: 'Helipad', x: 0, y: 0, z: 0,
    note: 'Start in the helicopter at Riverside. Practise a low pass over the yard or land beside the mill.' },
]

export function atStation(f: Flight, index: number) {
  const { x, y, yaw, z } = stations[index]
  if (yaw === undefined) return
  const p = f.pilot
  Object.assign(p, {
    x, y, yaw, z: walkingHeight(x,y,z,f.parking), focus: 1,
    mode: 'walking', parking: f.parking,
  })
  stand(p)
}
