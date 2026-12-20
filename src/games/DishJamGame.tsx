import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowRight, Check, ChevronsRight, Droplet, DropletOff, Pause, Redo2, RotateCw, Undo2, Volume2, VolumeX, X } from 'lucide-react'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { address, dishes, loads, placement, play, preview, same, score, start, type Command, type Dish, type Rack } from './dishJam/puzzle'
import { DishArt, Materials } from './dishJam/Dishes'
import { MovingDish } from './dishJam/MovingDish'
import { RackView } from './dishJam/RackView'
import { useControls, type Touch } from './dishJam/useControls'
import { useDrag } from './dishJam/useDrag'
import { createSounds } from './dishJam/sound'
import './dishJam/dishJam.css'

function IconDish({ id }: { id: Dish }) {
  const { shape } = dishes[id]
  const viewBox = shape === 'mug' ? '-98 -54 196 108' : shape === 'bar' ? '-50 -54 300 108'
    : shape === 'square' || shape === 'corner' ? '-50 -50 200 200' : '-50 -54 200 108'
  return <svg aria-hidden="true" viewBox={viewBox}>
    <DishArt id={id}/>
  </svg>
}

export function DishJamGame({ onExit }: { onExit: () => void }) {
  const [games, setGames] = useState(() => loads.map(start))
  const [level, setLevel] = useState(0)
  const [menu, setMenu] = useState<'pause' | 'loads' | null>(null)
  const [muted, setMuted] = useState(false)
  const [sound] = useState(createSounds)
  useEffect(() => () => sound.close(), [sound])
  const game = games[level]
  const { load, hand, zone, board } = game
  const { pieces } = load
  const view = preview(game)
  const current = score(load, board)
  const forecast = score(load, view.board)
  const landing = placement(game, view, forecast)
  const ready = !hand && current.solved
  const last = level === loads.length - 1
  function advance() {
    if (last) setMenu('loads')
    else {
      cue('rack')
      setLevel(level + 1)
    }
  }
  const switchLabel = hand ? zone === 'counter' ? 'Rack' : 'Counter' : 'Switch'
  const allSolved = games.every(g => score(g.load, g.board).solved)
  function choose(index: number) {
    const selected = games[index]
    if (score(selected.load, selected.board).solved && !selected.hand) {
      setGames(games.map((g, i) => i === index ? play(g, 'reset') : g))
    }
    cue('rack')
    setLevel(index)
    setMenu(null)
  }
  function toggleSound() {
    if (!muted) sound.close()
    setMuted(!muted)
  }
  const cue = (name: Parameters<typeof sound.play>[0]) => {
    if (!muted) { sound.unlock(); sound.play(name) }
  }
  function update(next: typeof game) {
    if (next.hand && next.zone !== 'counter' && !forecast.solved) {
      const check = preview(next)
      if (!check.conflicts.length && score(load, check.board).solved) cue('ready')
    }
    setGames(list => list.map((g, i) => level === i ? next : g))
  }
  function send(action: Command | 'pause' | 'back' | 'advance'): Touch | undefined {
    if (action === 'pause' || action === 'back' && !hand) { setMenu(menu ? null : 'pause'); return }
    if (action === 'advance' || (action === 'select' && zone === 'next')) {
      if (ready) advance()
      return
    }
    const next = play(game, action === 'back' ? 'cancel' : action)
    let touch: Touch | undefined
    if (hand && (action === 'select' || typeof action === 'object') && next.hand) touch = 'bump'
    else if (!hand && next.hand) touch = 'lift'
    else if (board !== next.board || hand && !next.hand) {
      touch = hand && ['mug', 'bowl', 'eggs', 'relish'].includes(hand.id) ? 'china' : 'metal'
      if (board !== next.board && score(load, next.board).solved) {
        cue(touch)
        touch = 'win'
      }
    } else if (next.hand?.turn !== hand?.turn) touch = 'turn'
    else if (zone !== next.zone || next.index !== game.index || !same(game.cursor, next.cursor)) touch = 'tick'
    if (touch && (touch !== 'tick' || hand)) cue(touch)
    update(next)
    return touch
  }
  const { pad, holding } = useControls(menu ?? String(level), !!hand, send, () => setMenu(open => open ?? 'pause'))
  const drag = useDrag(game, send, target => {
    if ('index' in target) {
      if (zone !== 'counter') update({ ...game, zone: 'counter' })
    } else if (zone !== target.rack || !same(game.cursor, target.point)) {
      update({ ...game, zone: target.rack, cursor: target.point })
    }
  })
  const cycle = pad ? 'Y / △' : 'Tab'
  const pick = pad ? 'A / ×' : 'Enter'
  const gripAction = zone === 'next' ? 'Select' : landing?.kind === 'invalid' ? 'Move or turn'
    : hand ? holding ? 'Release to place' : 'Place' : pad ? 'Grab' : 'Pick up'
  const fail = forecast.dry.find(d => same(d.point, game.cursor)) ?? forecast.dry[0]
  const message = landing?.outside ? 'Needs more room. Off the rack.'
    : landing?.kind === 'invalid' ? `Needs more room. ${address(landing.conflicts[0])} is occupied.`
    : landing?.kind === 'dry' ? `Fits, but no water at ${landing.dry.map(address).join(', ')}.`
    : hand && zone === 'counter' ? `Press ${pick} to return the ${dishes[hand.id].name.toLowerCase()}.`
    : ready ? 'All dishes reached!' : forecast.solved ? 'Perfect fit! Place to finish.'
    : landing ? 'Fits here.'
    : fail ? dishes[fail.by].name + ' blocks ' + address(fail.point) + '.'
    : load.hint
  const rack = (rack: Rack) => <RackView game={game} rack={rack} view={view} landing={landing}
    pointAt={point => { if (zone !== rack || !same(point, game.cursor)) update({ ...game, zone: rack, cursor: point }) }}
    select={point => send({ rack, point })}/>
  return <div className="dish-jam">
    <Materials/>
    <main className="dj-machine" data-large={pieces.length > 5} {...drag} data-pad={pad} inert={!!menu} style={{ '--cols': load.width, '--rows': load.height, '--count': pieces.length } as CSSProperties}>
      <header>
        <h1 aria-label="Dish Jam"><span>Dish</span> <b>Jam</b></h1>
        <div className="dj-score">
          <div>Loaded<strong>{current.loaded}/{pieces.length}</strong></div>
          <button onClick={() => setMenu('loads')} aria-label="Choose load">Load {String(level+1).padStart(2, '0')} / {String(loads.length).padStart(2, '0')}<strong>{load.title}</strong></button>
          <div>Reached<strong>{current.reached}/{pieces.length}</strong></div>
        </div>
        <div className="dj-options">
          <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleSound}>{muted ? <VolumeX/> : <Volume2/>}</button>
          <button aria-label="Pause" onClick={() => setMenu('pause')}><Pause fill="currentColor"/></button>
        </div>
      </header>
      <div className="dj-board" key={level}>
        <div className="dj-washer">
          {rack('lower')}<ChevronsRight className="dj-flow" strokeWidth={3.5}/>{rack('upper')}
        </div>
      </div>
      <div role="status" className="dj-message" data-placement={landing?.kind} data-alert={!hand && !!fail} data-ready={ready}>
        {ready || landing?.kind === 'fit' ? <Check/> : landing?.kind === 'dry' ? <DropletOff/>
          : landing || (!hand && fail) ? <X/> : <Droplet fill="#73defa"/>}{message}
        {ready && <button data-active={zone === 'next'} onClick={advance}>
          {pad && <kbd>X / □</kbd>}
          {last ? 'All loads' : 'Next load'} <ArrowRight/>
        </button>}
      </div>
      <div className="dj-counter">
        <div className="dj-tray">
          {pieces.map((id, i) => <button key={id} data-dish={id} aria-label={dishes[id].name} data-active={zone === 'counter' && game.index === i}
            data-loaded={!!board[id]} data-held={hand?.id === id} disabled={!!hand && hand.id !== id}
            onClick={() => send({ index: i })}>
            <span className="dj-tag">{dishes[id].rack}</span>
            <IconDish id={id}/>
            <span>{dishes[id].name}</span>
            {board[id] && hand?.id !== id && (forecast.dry.some(well => well.dish === id)
              ? <X className="dj-check dj-dry"/> : <Check className="dj-check"/>)}
          </button>)}
        </div>
      </div>
      {pieces.map(id => <MovingDish key={level + id} id={id} pose={hand?.id === id ? view.pose : board[id]}
        held={hand?.id === id} part={hand?.id === id && view.pose ? hand.part : 0} invalid={hand?.id === id && !!view.conflicts.length}/>)}
      <footer>
        <span><kbd>{pad ? 'Stick / D-pad' : '← ↑ ↓ →'}</kbd> Move</span>
        <span className="dj-grab"><kbd>{pick}</kbd> {gripAction}{pad && !hand && zone !== 'next' && ' · Hold to carry'}</span>
        <button className="dj-cycle" onClick={() => send('cycle')}><kbd>{cycle}</kbd> {switchLabel}</button>
        <button disabled={!hand} onClick={() => send('turn')}><kbd>{pad ? 'LT / RT' : 'Q / R'}</kbd><RotateCw/> Turn</button>
        {hand && <button onClick={() => send('cancel')}><kbd>{pad ? 'B / ○' : 'Esc'}</kbd><X/> Cancel</button>}
        <button disabled={!game.past.length && !hand} onClick={() => send('undo')}><kbd>{pad ? 'LB' : 'Z'}</kbd><Undo2/> Undo</button>
        <button disabled={!game.future.length || !!hand} onClick={() => send('redo')}><kbd>{pad ? 'RB' : 'Y'}</kbd><Redo2/> Redo</button>
      </footer>
    </main>
    {menu && <KeyboardDialog label={menu === 'loads' ? 'Choose load' : 'Game paused'} focusKey={'dj-' + menu}
      onClose={() => setMenu(null)} className="bumper-overlay dj-overlay">
      <div className="bumper-menu" data-menu-grid={menu === 'loads' ? 'rows' : undefined}>
        <p className="bumper-eyebrow">DISH JAM</p>
        <h2 className="bumper-dialog-title">{menu === 'pause' ? 'Paused' : allSolved ? 'All loads complete!' : 'Choose load'}</h2>
        {menu === 'loads' ? <>
          <div className="dj-loads">
            {loads.map((item, i) => <button className="bumper-button" key={item.title} onClick={() => choose(i)}>
              <IconDish id={item.pieces.find(id => dishes[id].rack === 'upper')!}/>
              <span>{i+1} · {item.title}</span>
              {!games[i].hand && score(item, games[i].board).solved && <small>✓ Replay</small>}
            </button>)}
          </div>
          <button className="bumper-button bumper-button-secondary" onClick={() => setMenu(null)}>Back</button>
        </> : <>
          <button className="bumper-button" onClick={() => setMenu(null)}>Resume</button>
          <button className="bumper-button bumper-button-secondary" onClick={() => { send('reset'); setMenu(null) }}>Reset load</button>
          <button className="bumper-button bumper-button-secondary" onClick={() => setMenu('loads')}>Choose load</button>
          <button className="bumper-button bumper-button-secondary" onClick={toggleSound}>{muted ? 'Enable sound' : 'Mute sound'}</button>
          <button className="bumper-button bumper-button-secondary" onClick={onExit}>Return to arcade</button>
        </>}
        <p className="bumper-help">Water passes through empty slots, under pan handles and through the grill’s center vent. Match the same slot on both racks.
          {pad && <><br/>Hold A / × to carry and release to place, or tap twice. LT / RT or L2 / R2 turn either way. B / ○ cancels.</>}
        </p>
      </div>
    </KeyboardDialog>}
  </div>
}
