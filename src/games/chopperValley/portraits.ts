import type { Point } from './flight.ts'
import { form } from './forms.ts'
import { Mesh } from './geometry.ts'
import type { Outfit } from './staff.ts'

// Painted onto the two facets either side of the nose. Follow the taper
// of the head, including when the character tips their chin to read.
export function portrait(head: Mesh, skin: number, hair: number, outfit: Outfit, bandaged: boolean, hurt: boolean) {
  for (const side of [-1, 1]) {
    function point(y: number, z: number): Point {
      const t = (z - .095) / .133
      return [.169 - .005 * t - y * (.611 + .034 * t), side * y, z]
    }
    const eye = 0x28222a
    head.quad(point(.036, .146), point(.055, .146), point(.055, .171), point(.036, .171), eye)
    if (!bandaged) {
      head.quad(point(.032, .185), point(.062, .182), point(.059, .19), point(.033, .194), hair)
      if (!hurt) head.quad(point(0, .116), point(.021, .12), point(.021, .127), point(0, .124), 0x743a2d)
    }
    if (outfit !== 'crew' && !(bandaged && side < 0))
      head.cone(.018, .102 * side, .122, .025, .025, .049, skin, 6)
    if (outfit === 'local' && !bandaged) {
      head.quad([.136,.051*side,.219], [.071,.115*side,.234],
        [.043,.111*side,.169], [.089,.095*side,.198], hair)
    }
  }
}

function kerchief() {
  const m = new Mesh()
  m.material = 26
  form(m, [
    [.01, 0, .24, .169, .161],
    [.01, 0, .279, .167, .158],
    [-.001, 0, .337, .141, .13],
    [-.038, 0, .376, .092, .081],
  ], [0xc63620, 0xffedce, 0xffedce], 8)
  m.cone(-.165, 0, .215, .057, .075, .102, 0xbf3119, 6)
  for (const s of [-1, 1]) m.tube([-.16,0,.25], [-.209,s*.062,.147], .032, 0xd04423, 5)
  return m
}

const aprons = new Map<string, { bib: Mesh; hat?: Mesh }>()

// The shopkeepers wear their work clothes behind the counter. The bib
// and pocket follow the torso as they bend to serve, write or pack.
export function counterApron(id: string, shop: string) {
  const cloth = id === 'june' && shop === 'bakery' ? 0xffedc7 :
    id === 'martin' && shop === 'hardware' ? 0xb7763f :
    id === 'nina' && shop === 'produce' ? 0x66904a : 0
  if (!cloth) return
  const apron = aprons.get(id)
  if (apron) return apron
  const m = new Mesh()
  m.material = 26
  const braid = id === 'june' ? 0xb53723 : 0x513631
  for (const s of [-1, 1]) {
    m.quad([.19,0,-.042], [.129,.167*s,-.042], [.116,.16*s,.081], [.169,0,.081], cloth)
    m.quad([.169,0,.081], [.116,.16*s,.081], [.156,.104*s,.389], [.188,0,.389], cloth)
    m.quad([.188,0,.389], [.156,.104*s,.389], [.155,.104*s,.414], [.182,0,.414], braid)
    m.quad([.162,.076*s,.41], [.153,.102*s,.41], [.124,.112*s,.495], [.132,.086*s,.495], cloth)
    m.quad([.132,.086*s,.495], [.124,.112*s,.495], [.054,.123*s,.54], [.059,.092*s,.54], cloth)
    m.quad([.059,.092*s,.54], [.054,.123*s,.54], [-.064,.133*s,.529], [-.059,.091*s,.536], cloth)
    m.quad([.118,.156*s,.066], [-.035,.203*s,.066], [-.035,.203*s,.102], [.118,.156*s,.102], cloth)
    m.quad([.175,0,.085], [.148,.089*s,.085], [.153,.089*s,.194], [.18,0,.194], braid)
    m.quad([.18,0,.193], [.153,.089*s,.193], [.152,.089*s,.207], [.18,0,.207], 0xffce78)
  }
  const uniform = { bib: m, hat: id === 'june' ? kerchief() : undefined }
  aprons.set(id, uniform)
  return uniform
}
