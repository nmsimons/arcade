import type { SummerScene } from './summerDialogue.ts'
import { jobSites } from './jobs.ts'
import { neighbours } from './district.ts'
import { meetingMina } from './mina.ts'
import { savedTin } from './sawdust.ts'
import type { WorkingFlight } from './workingDay.ts'
import type { Exchanges } from './exchanges.ts'
import type { ResidentId } from './residents.ts'

type Ride = { scene: SummerScene; rider: ResidentId }

// One invitation on selected journeys. Date alone isn't enough. Check
// the booking, including which leg the people in the cabin are on.
function rideScene(f: WorkingFlight): Ride | undefined {
  const { day } = f
  const job = day.jobs[day.selected]
  // A custom itinerary replaces the landmarks the original scene refers to.
  if (!job?.aboard || job.paid || job.closed || job.offer || job.tour) return
  const { id, visits, terms } = job
  const past = day.morning.season?.keepsakes
  const cabin = day.shift?.cabin
  if (job.smokeMarked !== undefined && f.time - job.smokeMarked < 5 && visits === 1) {
    if (terms?.client === 'nate') return { scene: 'bet', rider: 'nate' }
    if (terms?.client === 'fran') return { scene: savedTin(day) ? 'tin' : 'pump', rider: 'fran' }
  }
  const approaching = (name: string | undefined, distance: number) => {
    const site = jobSites().find(s => s.name === name)
    return site && Math.hypot(site.x - f.x, site.y - f.y) < distance
  }
  switch (day.morning.number) {
    case 3:
      if (terms?.pass === 'birthday' && !visits) return { scene: 'detour', rider: 'sylvie' }
      break
    case 6:
      if (id === 'watch' && f.z >= 40 && approaching('Fire lookout', 290)) return { scene: 'pier', rider: 'nate' }
      if (id === 'smoke-test' && visits) return { scene: 'tower', rider: 'fran' }
      break
    case 9:
      if (id === 'hiking') return { scene: 'river', rider: 'robin' }
      break
    case 11:
      if (id === 'registered' && cabin && !['search', 'photos'].includes(cabin.stage))
        return { scene: 'mail', rider: 'evie' }
      break
    case 13:
      if (id === 'line-patrol' && !visits) return { scene: 'patrol', rider: 'ken' }
      break
    case 15:
      if ((id === 'reflections' || id === 'watercolours') && !visits && approaching(terms?.sights?.[0], 240))
        return { scene: 'painting', rider: 'iris' }
      break
    case 16:
      if (id === 'boat-home') return { scene: 'hookOut', rider: 'lou' }
      break
    case 19:
      if (id === 'relief') return { scene: 'news', rider: 'nate' }
      break
    case 22:
      if ((id === 'footing' || id === 'switchbacks') && !visits && approaching(terms?.sights?.[0], 365))
        return { scene: 'miles', rider: 'mina' }
      break
    case 25:
      if (id === 'banks' && !visits && approaching('North bank', 270)) return { scene: 'eddy', rider: 'nell' }
      break
    case 26:
      if (id === 'four-beds' && cabin?.stage === 'key' && cabin.roof !== 'fixed') return { scene: 'roofers', rider: 'val' }
      break
    case 27:
      if (id === 'wet-boots' && meetingMina(day)) return { scene: 'bus', rider: 'nell' }
      break
    case 29:
      if (id === 'old-route' && !visits && approaching('Mail train', 163)) return { scene: 'train', rider: 'abe' }
      break
    case 32:
      if (id === 'survey') return { scene: 'rain', rider: 'miho' }
      break
    case 34:
      if (id === 'missing-marker' && visits === 2) return { scene: 'marker', rider: 'ken' }
      break
    case 35: {
      // It's already on the way to the cove. A look out the window is
      // enough. No extra waypoint or second pass if Jason flies straight on.
      const house = neighbours.homestead.lot
      if (id === 'bell-cabin' && f.pilot.mode === 'seated' && f.x > house.x &&
          Math.hypot(f.x - house.x, f.y - house.y) < 240) return { scene: 'oldHouse', rider: 'lara' }
      break
    }
    case 36:
      if (id === 'photo-finish' || id === 'cave-mouth') return { scene: 'race', rider: 'sam' }
      break
    case 37:
      if (id === 'relief') return { scene: 'sandwich', rider: 'nate' }
      break
    case 39:
      if (id === 'stone-lines' && visits === 1) return { scene: 'canyonWall', rider: 'ada' }
      break
    case 41:
      if (id === 'wedding-party' && !visits) return { scene: 'rings', rider: 'lena' }
      if (id === 'wedding-party' && day.shift?.firstWeek?.answered.includes('rings')) return { scene: 'ribbon', rider: 'gus' }
      break
    case 44:
      if (id === 'honeymoon' && past?.lights) return { scene: 'backup', rider: 'gus' }
      break
    case 45:
      if (id === 'long-lens' && !visits) return { scene: 'paint', rider: 'tom' }
      break
    case 47:
      if (id === 'fern-book' && visits && day.shift?.fernView && approaching(terms?.sights?.[0], 220))
        return { scene: 'oneEye', rider: 'ines' }
      break
    case 48:
      if (id === 'plant-press' && past?.fernView) return { scene: 'fern', rider: 'ines' }
      break
    case 49:
      if (id === 'park-sisters') return { scene: 'sister', rider: 'hana' }
      break
    case 56:
      if (id === 'star-home' && past?.wish) return { scene: 'seventeen', rider: 'omar' }
      break
    case 57:
      if (id === 'old-mill' && visits === 1 && approaching('Mill yard', 460)) return { scene: 'payday', rider: 'vera' }
      break
    case 58:
      if (id === 'two-rolls' && past?.card) return { scene: past.forwarding ? 'address' : 'cards', rider: 'jo' }
      break
    case 60:
      if (id === 'last-watch') return { scene: 'snow', rider: 'nate' }
      break
    case 61:
      if (id === 'registered' && day.morning.season?.winterWeek && past?.forwarding && cabin?.stage === 'home')
        return { scene: 'forwarding', rider: 'evie' }
      break
  }
}

export function inTransit(f: WorkingFlight, state: Exchanges) {
  if (!f.riders.length || (f.pilot.mode !== 'seated' && f.pilot.mode !== 'driving')) return
  const truck = f.pilot.mode === 'driving'
  if (truck ? Math.abs(f.truck.speed) < 2 : f.grounded || f.z < f.ground(f.x, f.y) + 18) return
  const ride = rideScene(f)
  if (ride && !state.seen.includes(ride.scene) && f.riders.some(r =>
    r.person.profile.id === ride.rider && r.mode === 'riding' && !r.slide && !!r.truck === truck)) return ride
}
