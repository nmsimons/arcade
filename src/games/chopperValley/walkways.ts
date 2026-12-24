import { woodPaths } from './northWoods.ts'
import { caseStop } from './dispatchBay.ts'
import { localPoint, trail, type Point } from './errands.ts'
import { track, lanes } from './roadSurvey.ts'
import { clinicFront, gardenGate, hospitalGarden, riverWalk } from './district.ts'
import { walks } from './lake.ts'
import { lookoutTrail, towerLadder, watch } from './lookout.ts'
import { gallery, northShore, southShore, valveTrail } from './reservoir.ts'
import { descent, summit } from './summit.ts'
import { trail as canyonTrail } from './canyon.ts'
import { rail, springWalk } from './lostTimber.ts'
import { walkAt } from './buildings/walking.ts'
import { setback } from './ladder.ts'

// A connected set of walks along the existing path and road surveys.
// Repeated coordinates are junctions. Separate banks, the upper deck
// and the two sides of the highway only meet at explicit crossings.
function shoulder(index: number, offset: number, every = 4) {
  const road = lanes[index]
  return road
    .filter((_, i) => i % every === 0)
    .map(([x, y], i) => {
      const a = road[Math.max(0, i * every - 1)],
        b = road[Math.min(road.length - 1, i * every + 1)]
      const scale = offset / Math.hypot(b[0] - a[0], b[1] - a[1])
      return [x - (b[1] - a[1]) * scale, y + (b[0] - a[0]) * scale]
    })
}
const alongRoad = (...ys: number[]) => ys.map((y) => [track(y) + (y < -36 || y > 10 ? 2.4 : 1.95), y])

export function walkingRoutes() {
  const north = alongRoad(
    -476,
    -453,
    -420,
    -383,
    -347,
    -315,
    -257,
    -238,
    -211,
    -176,
    -149,
    -132,
    -78,
    -61,
    -49,
    -36,
    -32,
    5,
    10,
  )
  const south = alongRoad(
    10,
    21,
    31,
    38,
    51,
    97,
    118,
    147,
    169,
    192,
    215,
    238,
    258,
    313,
    336,
    359,
    391,
    413,
    437,
    484,
    504,
    548,
    589,
    610,
  )
  const approach = shoulder(11, -3.57),
    camping = shoulder(12, -3.31)
  const west = shoulder(9, -2.28),
    hydro = shoulder(10, -2.3)
  const trackNorth = shoulder(5, -1.98)
  const lane = (...path: (number[] | Point)[]) => path.map((p) => (Array.isArray(p) ? trail(p[0], p[1], p[2]) : p))
  const hoists = gallery
    .slice()
    .reverse()
    .flatMap((lot) => {
      const { entry, rear } = walkAt(lot)(0).floor
      return [localPoint(lot, 0, entry), localPoint(lot, 0, rear)]
    })
  const bottom: Point = { ...trail(towerLadder.x, towerLadder.y + setback, watch.base), climb: 'ladder' }
  const top: Point = { ...trail(watch.x, watch.y + 3.07, watch.deck), climb: 'ladder' }
  let z = summit.z
  const granite = summit.pitches.flatMap(([offset, back, height], i) => {
    const x = summit.x + offset,
      y = summit.y - back
    // Reach for the low holds from standing. The third shelf slopes
    // away sharply, leaving a short jump to the first handhold.
    const foot = trail(x, y + (i === 2 ? 1.35 : 0.62), z)
    z += height
    return [
      { ...foot, climb: i + 1 },
      { ...trail(x, y - 0.44, z), climb: i + 1 },
    ]
  })
  const zebra = (y: number) => ({ ...trail(334.3, y), crossing: true })
  // Keep each surveyed path together on one line.
  // prettier-ignore
  return [
    lane(...north,...south.slice(1)),
    lane([19,-490.3],[19,-498]),
    ...woodPaths.map(path => lane(...path)),
    // Mill road, tractor shed and lookout.
    lane(north[0],[18,-473],[9,-481],[8,-490],[10,-491.8],[19,-490.3],[26,-491],[30,-491],[40,-498],[54,-511]),
    lane(north[11],[10,-56.5],[-2,-54.6],[-14,-54.6],[-27,-57],[-34,-62],...trackNorth.slice(1,-1),[-99,-89]),
    lane([-14,-54.6],[-8.63,-58],[-8.63,-61.8],[-18,-61.8]),
    lane([-27,-57],[-33,-61],[-33,-63.2]),
    lane([-2,-54.6],[-5,-61],[-4,-67],[-5,-69],[3.45,-76]),
    lane(north[13],[32,-38],[37,-34],[38,-31.2],[45,-31.4]),
    lane([-99,-89],[-83,-90],[-77,-92],[-75,-93.82]),
    lane(...lookoutTrail.slice(0,-1),bottom,top,[-160.87,-120.93,50.48],[-160.87,-124,50.48]),
    lane([-165,-116.2,42],[-164,-110,42]),
    // Flight base and village lanes.
    lane(south[0],[17.6,10.58],[10,10.89],[5,11.2],[3.5,11.25],[-3,11.27],[-7.5,11.6],[-17,11.6],[caseStop.x,11.6],[caseStop.x,caseStop.y]),
    lane([3.5,11.25],[3.5,14],[3.5,clinicFront-1.15]),
    lane([3,49.88],gardenGate,[hospitalGarden.gate,hospitalGarden.back + 1.15]),
    lane([5,11.2],[7.8,4],[7.6,-5.4],[1.19,-8.5],[1.19,-17.5,.18]),
    lane([-7.5,11.6],[-12.48,19],[-13.5,27],[-16,37],[-21,45],[-27,49.62]),
    lane(south[4],[24,49.36],[3,49.88],[-27,49.62],[-40,49.4],[-51.5,48.64],[-63,47.73],[-75,47.79],[-86,47.9],[-95,48.25],[-107,49],[-116,49.65]),
    lane([-63,47.73],[-63,45.05],[-63,42.65]),
    lane([-40,49.4],[-40,46.65]),
    lane([-51.5,48.64],[-51.5,53.42],[-51.5,68.5],[-60,68.5]),
    lane([-51.5,68.5],[-43,68.5]),
    lane([-116,49.65],[-118,53],[-121,56.44],[-125,60.4]),
    // Dam road, both lock houses and the two shores.
    lane([-116,49.65],...west,...hydro,[-647,59.2],[-654,59],[-658,59.85],[-668,59],[-675,61.91],[-684,60.2],[-689.7,51.2],[-690,31]),
    lane([-658,59.85],[-658,57.58],[-658,56.15]),
    lane([-654,59],[-654.48,62.3],[-654.62,65.66],[-657.43,65.628]),
    lane(...valveTrail,...hoists,...northShore.slice(0,-1),[-1053,-272,26]),
    lane(...southShore.slice(0,-1),[-1238,243,25]),
    ...walks.map(path=>lane(...path.map(([x,y])=>[x,y===-275?-272:y===245?243:y,25]))),
    lane([-1127,-264,25],[-1127,-260,24],[-1127,-243,24]),
    lane([-1061,-257,24],[-1061,-245,24]),
    lane([-1253,232,24],[-1253,219.2,23.72]),
    // Farms. Use the gate at the end of each cattle run.
    lane(south[3],[34,43],[40,47],[47,47.5]),
    lane(south[5],[36,98],[47,97],[48,93.36]),
    lane([36,98],[32,97],[23,103],[14,104],[6,98],[0,98],[-9,96],[-14,97],[-18,102]),
    lane(south[6],[40,120],[50,119],[47,115],[47,112.15]),
    lane(south.at(-5)!,[39,485],[49,487],[54,501],[59,505],[63,509],[63,515],[60,518],[56,519],[52,519],[46,519]),
    lane(south.at(-4)!,[27,504],[23,494]),
    lane(south.at(-3)!,[42,549],[49,549],[51.41,551],[51.41,558,1],[51.51,562.57,1]),
    lane(south.at(-2)!,[25,590],[10,591]),
    // From the trunk road along the edge of the green.
    lane(south[3],[34,20],[39,12],[48,7],[58,3],[78,2],[103,3.43],...approach.slice(1),[283,116.7],[294,115.58],[301.3,115.58],[311.5,115.58],[321,115.58],[328.35,115.58],zebra(114.6)),
    lane([103,3.43],[103,8],[107,12],[107,17],[109,20],[115,20],[116,30],[115,36],[112,36.84],[110,36]),
    lane([294,115.58],[295,111.18],[296,111.18],[301.3,111.18],[301.3,115.58]),
    lane([311.5,115.58],[311.5,110.15]),
    lane([328.35,115.58],[328.35,110.84],[326,110.15]),
    lane(zebra(114.6),zebra(127.4),[325,127.4],[314,126],[310,124.65],[304,124.65],[294,126],[286,128],[285,137],[281,137],[277,140]),
    lane([294,126],[296.6,129.8],[297,131.85]),
    lane([285,137],[286,141],[295,148.6],[298,150.8],[299,154.1]),
    lane(zebra(127.4),[346,125],[356,124],[367,123],[386.32,123],[397,124],[410,125],[416,125]),
    lane([356,124],[356,132],[355.92,136.45]),
    lane([386.32,123],[386.32,128],[386.32,133.8]),
    lane(zebra(114.6),[343,115],[348.3,110],[351,106.4],[358.8,105.5],[370.8,106.2],[377.7,103.5],[381,98.7],[382,94],[386,94],[389,93],[389,92.27]),
    lane(...riverWalk[0].slice(7)),
    lane([377.7,103.5],[386,111],[400,113.4],[411,116],[416,117.69],...camping.slice(1),[602,64]),
    lane([400,113.4],[400,110.4],[403,107.1],[403,104.9]),
    // Camp, the river crossing and the long trail back from the crown.
    lane([602,64],[608.4,53.8],[614,52.5],[620,53.5],[626,59],[627,70],[630,73],[636,72]),
    lane([626,59],[625.8,45],[627,35],[628,24],[626.4,15],[627,6],[628,1],[628,-6.4,.22]),
    lane([625.8,45],[615,44],[611,41.7],[611,38.9]),
    lane([627,35],[636.6,37.4],[636.75,32.64],[636,29.12],[635.8,25.86],[633.4,24]),
    lane([635.8,25.86],[636.4,25.13],[638.6,25.23],[640.66,25.35],[642,25.2],[642.77,21.6]),
    lane([636.6,37.4],[639,38],...canyonTrail.slice(2)),
    lane([997,4],[994,0],[994,-2,4],[994.6,-4,4],[994.6,-44,4],[994,-47,4],[994,-50,4],[990,-58,5],[990,-65,5]),
    lane(...descent.slice(0,-1)),
    lane([990,-65,5],...granite,descent[0]),
    lane([1049,41,6],[1055,47,6],[1050,56,6],[1053,67,6],[1064,74,6],[1064,81,6]),
    // The station and the baths share a footpath, isolated from the
    // valley roads. Stay on the platform side of the stranded engine.
    lane([1376,592],[1379,606],[1376,616,72],[1375,618.5],[1372,618.5],[1369,618],
      [1357,618],[1354,616,72],[1304,616,72],...springWalk.map(([x,y]) => [x,y,rail.z]),
      [1260,688],[1260,693],[1256,704]),
    lane([1260,688],[1250,688]),
  ]
}
