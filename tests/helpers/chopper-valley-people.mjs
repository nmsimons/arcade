import { begin, crossStreet, journeyFloor, street } from '../../src/games/chopperValley/errands.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { zebra } from '../../src/games/chopperValley/townPaving.ts'

// Start a specific interaction immediately without sending anyone on an
// artificial walk in the actual town.
export function stage(f,id,path,yaw) {
  const a=f.staff.find(person=>person.profile.id===id)
  const trip = path.length>1?begin(path):undefined
  Object.assign(a,{...path[0],yaw,trip,
    crossing:!!path[0].crossing,along:path[0].y-zebra.y,tread:undefined,
    floor:trip?(x,y)=>journeyFloor(trip,x,y):()=>path[0].z})
  stand(a,true)
  return a
}
export const apron=f=>stage(f,'kit',[street(-8.8,-2.4)],.22)
export const runner=f=>stage(f,'bo',[street(9.5,-2.1),{...street(9.5,2.9),pace:3.35}],Math.PI/2)
export const pedestrian=f=>stage(f,'robin',crossStreet().reverse(),Math.PI/2)
