import { liveRooms } from '../buildings/liveRooms.ts'
import { lots } from './plan.ts'
import { ground } from './survey.ts'
import { facade } from './scenery.ts'

export const rooms = () => liveRooms(lots, ground, facade, true)
