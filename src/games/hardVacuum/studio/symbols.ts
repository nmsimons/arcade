import { BatteryFull, Bot, Box, CircleDot, Cog, Crosshair, Diamond, DoorClosed, Frame, Hexagon, LifeBuoy, MapPin, Navigation, Orbit, Radio, Radiation, Route, Signpost, SquareTerminal, Type, Unplug, Waypoints, Zap } from 'lucide-react'
import type { Kind } from './model'
export const icons={rooms:Hexagon,passages:Waypoints,gates:DoorClosed,spawn:Navigation,circuits:Zap,source:BatteryFull,
  berths:Orbit,routes:Route,bots:Bot,patrol:Crosshair,emitters:Radiation,pickups:Unplug,caches:Box,pods:LifeBuoy,
  banks:Frame,records:SquareTerminal,machines:Cog,signs:Signpost,labels:Type,core:Diamond,cradle:CircleDot,outerLock:Radio,departure:MapPin}
export const tones:Record<Kind,string>={
  rooms:'#86dcb9',passages:'#70bea7',routes:'#63dde6',departure:'#9ae1b5',spawn:'#f3fbff',core:'#ffc46e',cradle:'#ffc46e',outerLock:'#96dfff',
  berths:'#7cfcb1',gates:'#ff976e',circuits:'#6cd4ff',source:'#ffae60',pickups:'#8eedaa',caches:'#ffce77',pods:'#d5b5ff',
  banks:'#b492fa',bots:'#ff8176',patrol:'#ff8176',emitters:'#be9aff',machines:'#74b1ab',records:'#8bdcff',signs:'#a0cab9',labels:'#a0cab9',
}
