export const dishes = {
  red: { name: 'Red pan', rack: 'lower', shape: 'pan' },
  blue: { name: 'Blue pan', rack: 'lower', shape: 'pan' },
  green: { name: 'Green pan', rack: 'lower', shape: 'pan' },
  tray: { name: 'Baking tray', rack: 'lower', shape: 'tray' },
  mug: { name: 'Mug', rack: 'upper', shape: 'mug' },
  bowl: { name: 'Dip bowl', rack: 'upper', shape: 'bowl' },
  grill: { name: 'Grill plate', rack: 'lower', shape: 'bar' },
  roast: { name: 'Roaster', rack: 'lower', shape: 'square' },
  eggs: { name: 'Egg cups', rack: 'upper', shape: 'bar' },
  relish: { name: 'Relish dish', rack: 'upper', shape: 'corner' },
  tin: { name: 'Muffin tin', rack: 'upper', shape: 'square' },
} as const
export type Dish = keyof typeof dishes
export type Rack = 'upper' | 'lower'
export type Load = { title: string; width: number; height: number; pieces: Dish[]; hint: string }
export const loads: Load[] = [
  { title: 'Tea for One', width: 2, height: 1, pieces: ['red', 'mug'], hint: 'Line up the mug with the pan handle.' },
  { title: 'Double Dip', width: 3, height: 2, pieces: ['red', 'blue', 'tray', 'bowl'], hint: 'Give both halves of the dip bowl a jet.' },
  { title: 'Bake Sale', width: 3, height: 3, pieces: ['red', 'blue', 'green', 'tray', 'tin'], hint: 'The muffin tin needs four jets in a square.' },
  { title: 'Eggs for Six', width: 3, height: 3, pieces: ['red', 'blue', 'green', 'tray', 'eggs', 'mug'], hint: 'Make a straight line of three jets for the egg cups.' },
  { title: 'Taco Night', width: 3, height: 3, pieces: ['grill', 'red', 'blue', 'tray', 'relish'], hint: 'Water passes through the middle of the grill plate.' },
  { title: 'Potluck', width: 3, height: 3, pieces: ['roast', 'red', 'blue', 'relish'], hint: 'Leave one corner free for the relish dish.' },
  { title: 'Diner Rush', width: 4, height: 3, pieces: ['grill', 'red', 'blue', 'green', 'tray', 'eggs', 'bowl'], hint: 'Line up three jets and leave a pair for the dip bowl.' },
  { title: 'Tea Party', width: 4, height: 3, pieces: ['grill', 'red', 'blue', 'green', 'tray', 'tin', 'mug'], hint: 'Which opening can you spare for the mug?' },
  { title: 'Full House', width: 4, height: 4, pieces: ['roast', 'grill', 'red', 'blue', 'tray', 'tin', 'bowl'], hint: 'Save a square for the muffin tin and a pair for the dip.' },
]

export type Cell = { x: number; y: number }
export type Pose = Cell & { turn: number }
export type Board = Partial<Record<Dish, Pose>>
export const address = ({ x, y }: Cell) => String.fromCharCode(65 + x) + (y + 1)
export const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y
const origin = { x: 0, y: 0, turn: 0 }

// The first cell is the pan body or the top left of the unrotated dish.
// Keep the order stable so any well or handle can serve as the pivot.
export function cells(id: Dish, pose: Pose): Cell[] {
  const { x, y, turn } = pose
  const dx = [1, 0, -1, 0][turn], dy = [0, 1, 0, -1][turn]
  const points = [{ x, y }]
  const shape = dishes[id].shape
  if (shape !== 'mug') points.push({ x: x + dx, y: y + dy })
  if (shape === 'bar') points.push({ x: x + dx * 2, y: y + dy * 2 })
  if (shape === 'square' || shape === 'corner') points.push({ x: x - dy, y: y + dx })
  if (shape === 'square') points.push({ x: x + dx - dy, y: y + dy + dx })
  return points
}

export function occupant(board: Board, rack: Rack, point: Cell) {
  for (const id of Object.keys(board) as Dish[]) {
    if (dishes[id].rack !== rack) continue
    const part = cells(id, board[id]!).findIndex(cell => same(cell, point))
    if (part >= 0) return { id, part }
  }
}

export function blocker(board: Board, point: Cell) {
  const hit = occupant(board, 'lower', point)
  if (hit?.part === 1 && (dishes[hit.id].shape === 'pan' || hit.id === 'grill')) return
  return hit?.id
}

export function score(load: Load, board: Board) {
  let loaded = 0, reached = 0
  const dry: { point: Cell; by: Dish; dish: Dish }[] = []
  for (const id of load.pieces) {
    const pose = board[id]
    if (!pose) continue
    loaded++
    const before = dry.length
    if (dishes[id].rack === 'upper') {
      for (const point of cells(id, pose)) {
        const by = blocker(board, point)
        if (by) dry.push({ point, by, dish: id })
      }
    }
    if (dry.length === before) reached++
  }
  return { loaded, reached, dry, solved: reached === load.pieces.length }
}

export type Game = {
  load: Load
  board: Board
  past: Board[]
  future: Board[]
  zone: Rack | 'counter' | 'next'
  index: number
  cursor: Cell
  hand?: { id: Dish; part: number; turn: number; from: Cell }
}

export function start(load: Load): Game {
  return { load, board: {}, past: [], future: [], zone: 'counter', index: 0, cursor: origin }
}

// The preview board is exactly what a successful drop will commit.
// Out-of-bounds rotations are allowed while held, even on a one-row rack.
export function preview({ board, load, hand, cursor, zone }: Game) {
  if (!hand) return { board, conflicts: [] as Cell[] }
  const { id, turn, part } = hand
  const lifted = { ...board }
  delete lifted[id]
  if (zone === 'counter') return { board: lifted, conflicts: [] as Cell[] }
  const offset = cells(id, { ...origin, turn })[part]
  const pose = { x: cursor.x - offset.x, y: cursor.y - offset.y, turn }
  const conflicts = cells(id, pose).filter(p => p.x < 0 || p.x >= load.width || p.y < 0 || p.y >= load.height
    || occupant(lifted, dishes[id].rack, p))
  return { board: conflicts.length ? lifted : { ...lifted, [id]: pose }, conflicts, pose }
}

// Only warn about water paths involving this dish. A dry well elsewhere
// shouldn't turn a good placement into a warning.
export function placement(game: Game, view: ReturnType<typeof preview>, forecast: ReturnType<typeof score>) {
  if (!game.hand || !view.pose) return
  const { id } = game.hand
  const footprint = cells(id, view.pose)
  const dry = forecast.dry.filter(well => well.dish === id || well.by === id).map(well => well.point)
  // Pin an overhang to the last visible slot, even when the far end of
  // a long dish extends two spaces past the rack.
  const conflicts = view.conflicts.map(p => {
    const edge = {
      x: Math.max(0, Math.min(game.load.width - 1, p.x)),
      y: Math.max(0, Math.min(game.load.height - 1, p.y)),
    }
    // The missing corner of the relish dish may be the nearest grid cell.
    return footprint.some(cell => same(cell, edge)) ? edge : game.cursor
  })
  const outside = conflicts.some((p, i) => !same(p, view.conflicts[i]))
  const kind = conflicts.length ? 'invalid' : dry.length ? 'dry' : 'fit'
  return { footprint, kind, dry, conflicts, outside }
}

export type Command = 'up' | 'down' | 'left' | 'right' | 'cycle' | 'previous' | 'turn' | 'turnBack' | 'select' | 'cancel' | 'undo' | 'redo' | 'reset'
  | { rack: Rack; point: Cell } | { index: number }

function commit(state: Game, board: Board): Game {
  const { past, hand, load } = state
  const changed = load.pieces.some(id => {
    const a = state.board[id], b = board[id]
    return a && b ? !same(a, b) || a.turn !== b.turn : a !== b
  })
  const index = load.pieces.findIndex(id => !board[id])
  const result = { ...state, hand: undefined, index: index < 0 ? state.index : index }
  if (hand && state.zone !== 'counter' && index >= 0) result.zone = 'counter'
  return changed ? { ...result, past: [...past, state.board], board, future: [] } : result
}

export function play(state: Game, action: Command): Game {
  const { hand, board, zone, load, cursor, past, future, index } = state
  if (typeof action === 'object') {
    if ('index' in action) {
      if (hand && load.pieces[action.index] !== hand.id) return state
      return play({ ...state, zone: 'counter', index: action.index }, 'select')
    }
    if (hand && dishes[hand.id].rack !== action.rack) return state
    return play({ ...state, zone: action.rack, cursor: action.point }, 'select')
  }
  if (action === 'reset') return commit({ ...state, zone: 'counter', cursor: origin, hand: undefined }, {})
  if (action === 'cancel' || (hand && (action === 'undo' || action === 'redo'))) {
    if (!hand) return state
    return { ...state, hand: undefined, cursor: hand.from, zone: board[hand.id] ? dishes[hand.id].rack : 'counter' }
  }
  if (action === 'undo' || action === 'redo') {
    const undo = action === 'undo'
    const target = (undo ? past : future).at(-1)
    if (!target) return state
    return {
      ...state, board: target, zone: 'counter', index: Math.max(0, load.pieces.findIndex(id => !target[id])),
      past: undo ? past.slice(0, -1) : [...past, board],
      future: undo ? [...future, board] : future.slice(0, -1),
    }
  }
  if (action === 'cycle' || action === 'previous') {
    const zones: Game['zone'][] = hand ? ['counter', dishes[hand.id].rack] : ['counter', 'lower', 'upper']
    if (!hand && score(load, board).solved) zones.push('next')
    return { ...state, zone: zones[(zones.indexOf(zone) + (action === 'cycle' ? 1 : -1) + zones.length) % zones.length] }
  }
  if (action === 'turn' || action === 'turnBack') {
    const step = action === 'turn' ? 1 : -1
    return hand ? { ...state, hand: { ...hand, turn: (hand.turn + step + 4) % 4 } } : state
  }
  if (action === 'select') {
    if (hand) {
      const result = preview(state)
      return result.conflicts.length ? state : commit(state, result.board)
    }
    if (zone === 'next') return state
    const hit = zone === 'counter' ? { id: load.pieces[index], part: 0 } : occupant(board, zone, cursor)
    if (!hit) return state
    const { id, part } = hit
    // Start a new pickup over free space. Don't use the spray solution
    // to choose a slot or rotate the piece for the player.
    let from = zone === 'counter' ? board[id] ?? origin : cursor
    if (!board[id] && occupant(board, dishes[id].rack, from)) {
      const slots = Array.from({ length: load.width * load.height }, (_, i) =>
        ({ x: i % load.width, y: Math.floor(i / load.width) }))
      const empty = slots.filter(p => !occupant(board, dishes[id].rack, p))
      from = empty.find(p => cells(id, { ...p, turn: 0 }).every(c => empty.some(e => same(e, c)))) ?? empty[0] ?? origin
    }
    return { ...state, zone: dishes[id].rack, cursor: from, index: load.pieces.indexOf(id),
      hand: { id, part, turn: board[id]?.turn ?? 0, from } }
  }
  const dx = Number(action === 'right') - Number(action === 'left')
  const dy = Number(action === 'down') - Number(action === 'up')
  if (zone === 'counter' || zone === 'next') {
    if (hand) return state
    if (action === 'up') {
      const id = load.pieces[index]
      return { ...state, zone: dishes[id].rack, cursor: board[id] ?? cursor }
    }
    const n = load.pieces.length
    return { ...state, zone: 'counter', index: (index + dx + dy + n) % n }
  }
  if (!hand) {
    if (action === 'down' && cursor.y === load.height - 1) {
      const hit = occupant(board, zone, cursor)
      return { ...state, zone: 'counter', index: hit ? load.pieces.indexOf(hit.id) : index }
    }
    if (action === 'right' && zone === 'lower' && cursor.x === load.width - 1) {
      return { ...state, zone: 'upper', cursor: { x: 0, y: cursor.y } }
    }
    if (action === 'left' && zone === 'upper' && cursor.x === 0) {
      return { ...state, zone: 'lower', cursor: { x: load.width - 1, y: cursor.y } }
    }
  }
  const x = Math.max(0, Math.min(load.width - 1, cursor.x + dx))
  const y = Math.max(0, Math.min(load.height - 1, cursor.y + dy))
  return { ...state, cursor: { x, y } }
}
