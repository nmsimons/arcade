// One continuous granite buttress opposite the landing. Each entry
// describes a crack's shift along the wall, setback and vertical gain.
export const summit = {
  x: 990, y: -68, z: 5, normal: -1,
  pitches: [[0, 0, 12], [-4, 7, 15], [1, 12, 21], [4, 17, 18], [0, 21, 26], [-5, 26, 24], [-2, 31, 17]],
}
export const crown = summit.pitches.reduce((z, p) => z + p[2], summit.z)
export const northBank = { name: 'North bank', x: summit.x, y: summit.y + 9, z: summit.z }

// From the top-out, round the head of the cirque, switch back on the
// west shoulder and return along the lower bank to the first pitch.
export const descent = [
  [988,-107,crown], [989,-114,crown], [985,-123,137], [975,-135,134], [959,-145,127],
  [942,-150,120], [930,-158,115], [915,-159,110], [900,-149,105], [895,-140,101],
  [898,-136,99], [909,-135,96], [923,-127,90], [940,-122,85], [946,-115,82],
  [945,-108,79], [939,-105,76], [925,-107,72], [906,-117,66], [887,-117,60],
  [877,-110,56], [877,-105,54], [889,-101,51], [909,-96,45], [928,-89,38],
  [938,-84,35], [937,-79,33], [924,-76,29], [906,-82,24], [885,-85,19],
  [870,-78,14], [869,-70,11], [876,-65,9], [887,-61,7], [898,-54,6],
  [907,-49,5], [920,-45,5], [941,-40,4], [960,-44,4], [978,-51,5],
  [990,-58,5], [990,-68,5],
]

function ease(a: number, b: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Back the vertical mesh with the same steps in the mountain survey.
// Outer ribs peel away from the face and merge into the existing flank.
export function summitHeight(x: number, y: number, z: number) {
  if (x < 852 || x > 1058 || y > -26 || y < -191) return z
  const side = Math.abs(x - summit.x)
  const back = summit.y - y
  if (side < 66 && back > -18) {
    const split = Math.sin(x * .29 + back * .094) + .65 * Math.cos(back * .38 + x * .18)
    const flank = ease(9, 40, side)
    let profile = summit.z
    for (const [, retreat, height] of summit.pitches) {
      const edge = retreat + flank * (9 * split + .37 * side)
      profile += height * ease(edge + 1., edge + 4 + 7 * flank, back)
    }
    const shelf = 1 - ease(44, 98, back)
    const mass = ease(-18, -6, back) * (1 - ease(13, 65, side)) * shelf
    z += (profile - .143 - z) * mass
  }
  if(side<13 && back>0 && back<44) return z
  // Sample the closest segment on the graded path once when baking the
  // terrain. The same triangles support every step and shadow afterwards.
  let nearest = 225, path = z
  for (let i = 1; i < descent.length; i++) {
    const [a,b,h] = descent[i-1], [u,v,k] = descent[i]
    if (x < Math.min(a,u)-15 || x > Math.max(a,u)+15 || y < Math.min(b,v)-15 || y > Math.max(b,v)+15) continue
    const dx = u-a, dy = v-b
    const t = Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
    const d = (x-a-t*dx)**2 + (y-b-t*dy)**2
    if (d < nearest) {
      nearest = d
      path = h+(k-h)*t
    }
  }
  return path + (z-path)*ease(3.1,14,Math.sqrt(nearest))
}
