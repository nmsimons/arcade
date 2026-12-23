import { bladeFinish } from '../../src/games/chopperValley/finishes.ts'
// Use the same vertex streams as a fresh game, including tyres, helmets,
// lights and the tip of the tail. No display scaling per reference.
import { Mesh, helicopter } from '../../src/games/chopperValley/geometry.ts'
import { initialFlight } from '../../src/games/chopperValley/flight.ts'
import { framing } from '../../src/games/chopperValley/view.ts'
import { pilotId } from '../../src/games/chopperValley/pilot.ts'
import { traveller } from '../../src/games/chopperValley/crew.ts'
import { cattleModels, drawCattle } from '../../src/games/chopperValley/cattle.ts'
import { vehicle, timber, utility } from '../../src/games/chopperValley/vehicles.ts'
import { measure } from '../../src/games/chopperValley/buildings/models.ts'

export function references() {
  const f = initialFlight()
  const models = {}
  function add(name, draw) {
    const mesh = new Mesh()
    draw(mesh)
    models[name] = { mesh, ...measure(mesh) }
  }
  add('Pilot', (m) => traveller(m, f, [0, 0, 0], Math.PI / 2, pilotId, { duck: 0, reach: 0 }))
  add('Worker', (m) => traveller(m, f, [0, 0, 0], Math.PI / 2, 0, { duck: 0, reach: 0 }))
  add('Car', (m) => vehicle(m, 4, 0xb95436))
  add('Utility', (m) => utility(m, -12))
  add('Log truck', (m) => timber(m))
  for (const [name, length, color] of [
    ['Ambulance', 5.8, 0x268476],
    ['Fire engine', 6.6, 0xc64327],
    ['Bus', 10.4, 0xe69621],
  ]) {
    add(name, (m) => vehicle(m, length, color))
  }
  add('Helicopter', (m) => {
    const a = helicopter(f)
    // Exclude bystanders and moving scenery from the aircraft stream.
    for (let i = 0; i < a.length; i += 5)
      if (a[i + 4] === 5 || a[i + 4] === 6 || Math.trunc(a[i + 4]) === bladeFinish)
        m.write(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4])
  })
  add('Cow', (m) => {
    const herd = f.wildlife.herds[0]
    const cow = { ...herd.cows[0], x: 0, y: 0, heading: 0, coat: 0, grazing: 0, alert: 1 }
    f.wildlife.herds = [{ ...herd, cows: [cow], pen: { ...herd.pen, north: -3, south: 3 } }]
    drawCattle(m, f, framing(f, 0, 800, 500, false), cattleModels(Mesh))
  })
  return models
}
