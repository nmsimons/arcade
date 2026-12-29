import { cameraSubjects as subjects } from './aerial.ts'
import { mainStreet } from './district.ts'
import { Mesh, type LiveMesh } from './geometry.ts'
import { at, worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { sill } from './buildings/rooms.ts'
import { supperTonight } from './summerCalendar.ts'
import type { Flight } from './flight.ts'
import type { View } from './view.ts'

// The same print goes on the album in the lounge and into the pilot's
// hands at reading distance. Bake its tiny world mesh just once per photo.
function album(birthday = false) {
  const lot = mainStreet.hotel.lot
  const table = walkAt(lot)(0).floor.props.find(p => p.item === 'lowTable')!
  return { ...worldPoint(lot, table.x + (birthday ? .24 : -.24), table.y - (birthday ? .087 : .025)),
    z: lot.z + sill + (birthday ? .438 : .491) }
}

function mount(photo: HTMLImageElement, birthday: boolean) {
  const page = document.createElement('canvas')
  const cols = page.width = 30, rows = page.height = 20
  const c = page.getContext('2d')
  if (!c) return
  c.drawImage(photo, 0, 0, cols, rows)
  const pixels = c.getImageData(0, 0, cols, rows).data
  const m = new Mesh()
  const book = album(birthday)
  m.material = 8
  at(m, book.x, book.y, book.z, birthday ? .09 : -.12, () => {
    m.box(-.207, -.148, 0, .414, .296, .007, 0xffedc4)
    const w = .38 / cols
    for (let i = 0; i < cols * rows; i++) {
      const j = i * 4
      const tint = (pixels[j] << 16) | (pixels[j + 1] << 8) | pixels[j + 2]
      m.sheet(-.19 + (i % cols) * w, -.133 + Math.floor(i / cols) * w, .009, w, w, tint)
    }
  })
  return new Float32Array(m.data)
}

type Copy = { uri: string; image: HTMLImageElement; mesh?: Float32Array }
const copies: (Copy | undefined)[] = []
function weddingPrint(f: Flight) {
  const day = f.day
  if (day && day.morning.number >= 45) return day.morning.season?.keepsakes?.portrait
}

function display(f: Flight, birthday: boolean, preview = false) {
  const morning = f.day?.morning
  const uri = (preview ? f.day?.shift?.ceremony?.photo :
    birthday ? morning && morning.number >= 31 ? weddingPrint(f) ?? morning.season?.keepsakes?.birthday : undefined :
    morning?.season?.postcard)?.image
  return cachedPrint(uri, preview ? 2 : Number(birthday))
}

function cachedPrint(uri: string | undefined, index: number) {
  if (!uri || typeof Image === 'undefined') return
  const copy = copies[index]
  if (copy?.uri !== uri) {
    const paper: Copy = { uri, image: new Image() }
    if (index < 2) paper.image.onload = () => { paper.mesh = mount(paper.image, index === 1) }
    paper.image.src = uri
    copies[index] = paper
    return paper
  }
  return copy
}

export function loungeTable(m: LiveMesh, f: Flight) {
  const paper = display(f, false), birthday = display(f, true)
  if (paper?.mesh) m.appendWorld(paper.mesh)
  if (birthday?.mesh) m.appendWorld(birthday.mesh)
}

export function readPostcard(c: CanvasRenderingContext2D, f: Flight, v: View) {
  const photo = f.day?.shift?.ceremony?.photo
  if (photo?.image && !f.day?.shift?.alarm && f.time < photo.at + 6) {
    const preview = display(f, true, true)
    if (preview?.image.naturalWidth) showPrint(c, f, v, preview, Math.min(1, (photo.at + 6 - f.time) * 2), true, true)
    return
  }
  if (f.day && supperTonight(f.day.morning) && f.rooms?.cut?.lot.household === 'hart') {
    // Turn the page with Fran. The first print keeps the place Val
    // saved for Jason. A photo he didn't join stays a single print.
    const turn = f.day.shift?.firstWeek?.turn
    const portrait = weddingPrint(f)
    if (turn?.near !== 'fran' || !portrait?.image) return
    const first = turn.index === 0 && portrait.first
    const paper = cachedPrint(first || portrait.image, first ? 3 : 2)
    if (paper?.image.naturalWidth) showPrint(c, f, v, paper, 1, true, false, !!first)
    return
  }
  if (!f.day?.morning.season || f.rooms?.cut?.lot !== mainStreet.hotel.lot || f.rooms.level || f.rooms.name !== 'Lounge' ||
      f.conversation || f.pilot.mode !== 'walking' || f.pilot.travel.mode !== 'ground') return
  const card = f.day.morning.season.postcard
  const distance = (book: ReturnType<typeof album>) => Math.hypot(f.pilot.x - book.x, f.pilot.y - book.y)
  const birthday = !!display(f, true)?.mesh && (!card?.image || distance(album(true)) <= distance(album()))
  const print = display(f, birthday)
  if (!print?.mesh) return
  const r = distance(album(birthday))
  if (r >= 2.15) return
  const amount = Math.min(1, (2.15 - r) / .55)
  showPrint(c, f, v, print, amount, birthday)
}

function showPrint(c: CanvasRenderingContext2D, f: Flight, v: View, print: Copy, amount: number, birthday: boolean, preview = false, first = false) {
  const wedding = preview ? f.day?.shift?.ceremony?.photo : birthday && weddingPrint(f)
  const withJason = wedding && wedding.withJason && !first
  const card = f.day?.morning.season?.postcard
  const portrait = v.h > v.w * 1.08
  const s = portrait ? Math.min(.82, v.w / 386, (v.h * .37 - 87) / 268) :
    Math.min(1, v.w / 814, (v.h - 134) / 274)
  if (s < .34) return
  const left = v.project(f.pilot.x, f.pilot.y, f.pilot.z).x < v.w * .55
  const x = portrait ? v.w / 2 - 156 * s : left ? v.w - 330 * s - 12 : 20
  const y = portrait ? 87 : v.h < 430 ? 86 : 126
  c.save()
  c.globalAlpha = amount
  c.translate(x, y + (1 - amount) * 12)
  c.scale(s, s)
  c.rotate(-.029)
  c.shadowBlur = 17
  c.shadowOffsetY = 5
  c.shadowColor = '#061d20aa'
  c.fillStyle = '#ffefd1'
  c.fillRect(0, 0, 314, 268)
  c.shadowColor = 'transparent'
  c.drawImage(print.image, 13, 13, 288, 192)
  c.fillStyle = '#163b38'
  c.textAlign = 'left'
  c.font = 'bold 18px "Archivo", sans-serif'
  c.fillText(wedding ? 'Fran & Nate' : birthday ? 'For Dad' : subjects[card!.id].name, 15, 230, 163)
  c.textAlign = 'right'
  c.font = 'bold 14px "Archivo", sans-serif'
  c.fillStyle = '#ac4f2e'
  c.fillText(wedding ? 'DAY 42  ·  ' + (withJason ? 'VAL' : 'JASON') : birthday ? 'DAY 3  ·  SYLVIE' : 'DAY ' + card!.day + '  ·  ' + card!.score + '/100', 299, 229)
  c.textAlign = 'left'
  c.fillStyle = '#355d55'
  c.font = 'italic 16px Georgia, serif'
  c.fillText(wedding ? (withJason ? 'There. Now that’s everybody.  — Nate' : 'Canyon camp, down by the pier') :
    birthday ? 'I poured that bit on the left.  — Dad' : 'I kept one for the lounge.   — Evie', 15, 253, 284)
  c.restore()
}
