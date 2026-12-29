import { opened, type Shore } from './community.ts'
import type { Plan, Summer } from './season.ts'
import { seasonLength } from './summerCalendar.ts'
import { price } from './story/rates.ts'
import { party, type Mission } from './story/schema.ts'
import { jobSites } from './jobs.ts'

// All three jobs use the normal dispatch list, including the helicopter
// and passengers already in the world. Never displace an authored mission.
function free(plan: Plan, ...people: string[]) {
  return !plan.off && !plan.part && !plan.clock && !!plan.jobs.length &&
    plan.jobs.every(j => typeof j !== 'string' && j.priority !== 'rescue' && j.terms &&
      !party(j.terms).some(id => people.includes(id)) &&
      !j.terms.contacts?.some(c => people.includes(c.person)))
}

function timber(plan: Plan) {
  const terms: Mission = {
    type: 'sling', lift: 'timber', client: 'leon', title: 'A roof for camp',
    from: 'Mill yard', to: 'Canyon camp',
    request: 'Pick up the blue-banded timber at Mill yard. Lower it into the circle at Canyon camp. The crew will take it by road if you pass.',
    completion: 'That puts us a day ahead. I’ll start on the posts.',
  }
  plan.jobs.push({ id: 'camp-timber', community: 'timber', priority: 'outing', offer: 'board', agreed: 0, terms })
}

function mechanics(plan: Plan, returning: boolean) {
  const terms: Mission = {
    type: 'ride', client: 'hugh', companions: ['oscar'], side: -1, helicopter: true,
    ...returning ? {
      title: 'The early shift', from: 'Canyon camp', to: 'Mill yard',
      plan: 'Returning the bunkhouse key', arrival: 'Signing in for the early shift',
      request: 'Hugh and Oscar stayed at the new bunkhouse. Fly them back from Canyon camp to Mill yard.',
      completion: 'Oscar was asleep before I’d got my boots off. Those beds are all right.',
    } : {
      title: 'Two beds at camp', from: 'Mill yard', to: 'Canyon camp',
      plan: 'Packing the repair kit', arrival: 'Checking in at the bunkhouse',
      request: 'The camp pump needs work. Fly Hugh and Oscar from Mill yard to the new bunkhouse at Canyon camp. Pick them up tomorrow at the ordinary rate.',
      completion: 'Lucia’s left us the key. See you at the clearing in the morning.',
    },
  }
  const id = returning ? 'crew-out' : 'crew-in'
  plan.jobs.push({ id, priority: returning ? 'duty' : 'outing', offer: 'board',
    agreed: price(terms, jobSites(), false, id).fare, terms })
}

function groceries(plan: Plan, shore: Shore, last: boolean) {
  const passengers = { type: 'ride', client: 'miho', side: -1, helicopter: true } as const
  plan.jobs.push({
    id: 'market-day', community: 'market', priority: 'duty', offer: 'board', agreed: 0,
    terms: {
      ...passengers, companions: ['ken'], title: 'Market day', from: shore, to: 'Town green',
      plan: 'Comparing shopping lists', arrival: 'Walking to Valley Produce',
      request: 'Collect Miho and Ken at ' + shore + '. Land at Town green and let them shop. Bring them home today. Both flights are prepaid.',
      completion: 'Nina’s set our order aside. We’ll meet you back here with the bags.',
    },
  }, {
    id: 'market-home', community: 'return', priority: 'duty', offer: 'standby', agreed: 0,
    call: { id: 'market-home', when: 'completed', after: 'market-day' },
    terms: {
      ...passengers, companions: ['ken'], title: 'Groceries for the shore', from: 'Town green', to: shore,
      plan: 'Waiting with the groceries', arrival: 'Sorting the orders',
      request: 'Miho and Ken are collecting their bags at Valley Produce. Meet them at Town green and fly them home to ' + shore + '.',
      completion: last ? 'They’re waiting with next month’s list already. I’ll leave it with Kit.' :
        'Tomatoes right to the door. I’ll take the eggs next time.',
    },
  })
}

export function communitySchedule(s: Summer, date: number, plan: Plan, tomorrow: () => Plan) {
  const t = s.town
  if (!t || date >= seasonLength && date < seasonLength + 8) return
  if (t.crew) {
    // The return was reserved when the first leg went on the board.
    mechanics(plan, true)
    return
  }
  if (t.builds.shelter && !opened(s, 'shelter') && free(plan, 'leon') && plan.jobs.length <= 3 &&
      plan.jobs.every(j => typeof j !== 'string' && j.terms?.type !== 'sling')) {
    timber(plan)
    return
  }
  if (date <= seasonLength) return
  const due = (d: number, schedule: Plan) => t.market && d >= t.market.earliest && free(schedule, 'miho', 'ken')
  if (t.market && due(date, plan)) {
    groceries(plan, t.market.shore, t.market.remaining === 1)
    return
  }
  if (plan.jobs.length > 2 || !opened(s, 'lodge') || (t.lastCrew && date - t.lastCrew < 6) || !free(plan, 'hugh', 'oscar')) return
  const next = tomorrow()
  if (next.jobs.length <= 3 && !due(date + 1, next) && free(next, 'hugh', 'oscar')) mechanics(plan, false)
}
