// One country road continues between the approach surveys. A shallow bend
// follows the edge of the green. Everything off the carriageway is gravel.
const west=280,east=416
export const centre = (x:number) => x<340 || x>east ? 121 : 121 - 2.34*Math.sin(Math.PI*(x-340)/(east-340))**2
export const villageRoad = Array.from({length:(east-west)/2+1},(_,i)=>[west+i*2,centre(west+i*2)])
export const streetLevel = .019
export const highwayHalfWidth = 2.92
export const highwayShoulder = 3.45
export const sealEnd = east + 6
export const onVillageRoad = (x: number, y: number) =>
  x >= west && x <= sealEnd && Math.abs(y - centre(x)) < highwayShoulder

// A common sight line between the two footpaths, without city kerbs.
export const lamps = [312, 335, 351]
export const zebra = { x: 334.3, y: 121, halfWidth: 1.3, approach: 5.2 }
export function usingZebra(a: { crossing: boolean; along: number }) {
  return a.crossing && Math.abs(a.along) < zebra.approach
}
