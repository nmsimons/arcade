import { useLayoutEffect, useRef, useState } from 'react'
import type { Tool } from './editor'
import { BuilderIcon } from './BuilderIcon'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'

const SECTIONS = ['Canvas', 'Inspector', 'Objects', 'Levels', 'Shortcuts', 'Controller'] as const
type Section = typeof SECTIONS[number]
const OBJECT_NOTES: Partial<Record<Tool, string>> = {
  'back-wall': 'Background and lighting are separate. In Level → World, choose Indoor wall or Blue sky, then Whole level or Day and night regions. Outside regions sets the default light. Each named back wall chooses Day or Night; the frontmost one wins on overlaps. Select its outline or choose it in the Back walls list. Drag inside to move, square handles resize, and Node edits its corners. Clipboard, groups, rotate, flip and Undo work normally. It never creates a solid surface or robot cover.',
  'float-switch': 'A buoyant ball on a hinged arm. Water or a gravity lift raises it; gravity and physical loads lower it. Choose Raised or Lowered activation, then connect Activates. A small gap between on and off prevents chatter.',
  'level-gauge': 'A depth board on the wall of a pool, with a lamp. Its red mark is the switching height: it is on while the waterline is at or above the mark, or at or below it, exactly, with no gap. Put the mark inside a pool, then connect Activates. EMP switches it off.',
  'logic-relay': 'Combines connected switches with OR, AND or XOR and optional Reversed, then sends its result to the items in Activates. The node appears only in the studio; it has no physical shape, light or sound during play. Relay output is always enabled.',
  'grade-gate': 'Averages the best grades of the level doors it lists in this facility area: A scores 4, B 3, C 2, D 1, and an F or a level not yet finished 0. It is on while the average reaches its grade, optionally Reversed, and sends that to the items in Activates. The node appears only in the studio.',
  bulkhead: 'Power Always open opens the bulkhead whenever the robot is in the area. Switched opens it only while its connected switches are on. Each bulkhead is also a switch: its Activates turn on once the area beyond is complete. Areas with multiple courses allow one unfinished course. On the concourse, wire the bulkheads of the wings a sealed wing needs to its bulkhead, with Logic AND.',
  'course-door': 'Power Always open opens the door whenever the robot is in the area. Switched opens it only while its connected switches are on, as a switched exit does. Each door is also a switch: its Activates turn on once its level is passed at D or better. Wire each door to the next, or use a grade average.',
  platform: 'Square handles resize the whole shape. A terrain shape must keep at least three nodes.',
  rope: 'An attached anchor moves with its terrain. Use the inspector to attach or detach it, or to tie its free end.',
  'tied-rope': 'Each anchor attaches to a terrain edge it is dropped near and moves with that terrain. Drag either anchor’s handle to move it alone, or the rope to move both. Length sets the slack. During play, Left and Right shimmy along a level stretch and Up and Down climb a steep one. Release lets switches drop one anchor for the rest of the run.',
  ladder: 'During play, Up and Down climb; jump leaves the ladder.',
  pusher: 'Drag either square handle on the patrol line to set its range, or edit the limits in the inspector. Mode chooses red Shove or lightning-blue EMP + shove. EMP contact disables player movement and actions until two seconds after separation; gravity and physical pushing continue. Disabling the bot with EMP stops its contact shock. Headlight adds a narrow beam aimed ahead and downward in day and night; EMP switches it off. Shovebots chase the player, wind up, then charge. Their body pushes through contact. You can stand on top, but a sudden charge can pull the bot out from under your feet.',
  repulsorbot: 'Uses a broader player rig with flared forearms and lower legs, large feet, and palm repulsors. It acquires you through line of sight, remembers your last confirmed position, and searches reachable routes across the level using running, jumps, ledge grabs, and climbing. It can press plates or shoot plate cargo to interfere through ordinary wiring. It climbs over boxes and balls. Blue fields let it pass; red fields contain it. Within firing distance it charges for 0.8 seconds, locks aim near the end, and fires. Dodge or use cover during the final windup. Recovery lasts 1.4 seconds. Terrain, props and red fields block shots. Your carried EMP disables it for five seconds; your repulsor interrupts its shot. Trapping it is a useful way to secure a route.',
  lift: 'Choose Always on for continuous cycling, or Switched to follow connected plates and coin switches. Turning off pauses it in place; turning on resumes its trip. Obstructions limit its travel.',
  'moving-platform': 'Works like an elevator, traveling horizontally. It carries riders and objects, pauses at each end, and reverses at obstructions. Travel distance sets the range; Flip horizontally reverses the direction without moving its starting position.',
  gate: 'Gates are 20 units thick. Vertical gates rise by their own height while activated.',
  'horizontal-gate': 'Horizontal gates are 20 units thick. Releasing the plate closes either kind of gate. If closing catches the player or an object, the gate reopens and waits for the path to clear.',
  plate: 'Pressure is on while held. Switch changes once on the first press and stays depressed until restart. Toggle reverses on each press after release. Switch and Toggle can start off or on. Set Toggle group to share one state and starting setting across several toggles; pressing any member flips all their indicators. One plate can activate several switched items, including the exit. Flip vertically faces a ceiling plate downward; inverted feet and objects against the ceiling press it. Snap chooses floor or ceiling automatically.',
  'vertical-plate': 'A pressure plate on a wall face. Contact presses it rather than weight: a body leaning, braced or standing on it, palms pushing it, or a box or ball held against it. It has the same Pressure, Switch and Toggle modes. Moving it snaps to the nearest face pointing its way; Flip horizontally moves it to the far side of its wall. Its length runs down the face.',
  'force-field': 'Choose Blue to block only the player, or Red to block boxes, balls, shovebots, ropes and moving mechanisms while the player passes through. Light passes through both. End handles resize the length. Always on is the default; Switched supports ordinary wiring, Logic, Reversed and Relay. An EMP shot hitting either color’s beam or emitters disables that field for five seconds. Activation waits for the affected bodies to clear.',
  'horizontal-force-field': 'The same barrier, placed horizontally. Blue supports the player, including under reverse gravity; Red supports objects while the player passes through. It has no lip to hang from.',
  'gravity-plate': 'Flip vertically mirrors the emitter to the top edge of its rectangle for ceiling placement. The field remains the same rectangle and gravity strength stays unchanged: negative pulls up, positive pulls down. Snap chooses floor or ceiling automatically. A ceiling click places the rectangle below the emitter; edge and corner handles resize it.',
  'vertical-gravity-plate': 'The emitter stands on the left or right edge of its rectangle and the field pulls sideways: positive Gravity toward the emitter, negative away from it. Props and ropes fall sideways; the player turns onto the wall and walks along it with Up and Down; pressing toward the wall crouches. Flip horizontally moves the emitter to the other edge. Ledges, ladders, ropes and pushing are not available from a wall, and the field may not overlap water.',
  water: 'An always-present semi-transparent blue rectangle with fixed buoyancy. Bodies settle partly submerged. Up swims up and Down dives; combine with horizontal movement for diagonals. Release to glide, then ease into an upright float at your reached depth underwater. Stand or walk on the pool floor with relaxed arms; Down crouches and Up swims away; Jump at the surface helps you get out. Swim to push objects. Only stable supported crates offer a grip: use Up, with a surface jump first if needed. Terrain banks can catch automatically. Floating objects react to landings, rider weight and pushing.',
  'wall-light': 'The goal indicator face on the back wall, with a circular rim in the post color. Its face turns green when its switch rule is on. It supports Logic, Reversed and Relay; it does not cast a spotlight or block movement.',
  light: 'Night mode belongs to the Inspector’s Level tab. Night mode off uses angled sunlight and a bright ambient fill; terrain receives ambient only. Whole-level Night uses the dark course wall, keeping spotlights distinct. Day and night regions in Level → World allow bright and dark areas with either Indoor wall or Blue sky. Turning Night mode off preserves the lamps. Direction is clockwise: 0 right, 90 down. Always on lights work until an EMP; Switched lights use one or more pressure plates or coin switches. Flicker adds irregular dimming and brief dropouts, like a malfunctioning lamp, in the studio and during play. Spotlights stay fixed on the back wall. Hold to preview and the canvas Lighting toggle never change saved settings.',
  timer: 'A six-by-two-square digital clock shows minutes and seconds up to 59:59. Stopwatch effects change the digit color and left status LED. Entering the open exit locks the time; results retain full precision.',
  text: 'Official uses clean lettering; Graffiti uses red marker lettering. Rotation turns the text around the center of its area, in degrees. Resize handles follow the rotated area. Text wraps inside its area; resize it to show more lines.',
  stopwatch: 'Each watch adds 10 seconds to the remaining pause. Collected watches return on restart.',
  'time-bonus': 'Seconds off sets the number inside the arrow, from 1 to 9. Collection subtracts that many elapsed seconds, stopping at zero. Any unused seconds are lost. Restarting restores the item.',
  'time-penalty': 'Seconds added sets the number inside the clockwise arrow, from 1 to 9. Collection immediately adds that many seconds, even while the clock is frozen. Restarting restores the item.',
  'fast-stopwatch': 'The clock runs at double speed for 5 seconds of gameplay. Extra fast watches extend the duration, never the speed. A normal stopwatch freezes the clock while both effects count down. Pausing the game pauses both effects; restarting clears them.',
  emp: 'Cuts power for 5 seconds. Gates, elevators, moving platforms, and shovebots stop in place, then resume. Spotlights fade off while ambient light stays unchanged. Always-on exits stay usable; switched exits follow their inputs. Pressure plates turn off. Switch and Toggle retain their state, but new presses wait for power. Coins still fill their switches, but a full switch waits for power before activating. Activated coin switches stay latched. Extra EMPs add 5 seconds; pausing pauses the outage, and restarting clears it.',
}
const SHORTCUTS = [
  { group: 'Controls', items: [['Arrow keys', 'Focus the control in that direction'], ['Enter', 'Activate a control or start editing a field'], ['Tab / Shift + Tab', 'Move through controls, including the canvas']] },
  { group: 'Tools', items: [['V', 'Pointer'], ['N', 'Node'], ['P / R / L', 'Terrain / Rope / Ladder'], ['Esc', 'Clear selection and return to Pointer'], ['F1', 'Open Help']] },
  { group: 'Editing', items: [['Ctrl/⌘ + Z', 'Undo'], ['Ctrl/⌘ + Shift + Z', 'Redo (Ctrl/⌘ + Y also works)'], ['Ctrl/⌘ + D', 'Duplicate selected objects'], ['Ctrl/⌘ + X / C / V', 'Cut / copy / paste objects between levels'], ['Ctrl/⌘ + A', 'Select all objects on the canvas'], ['Ctrl/⌘ + G', 'Group selected objects'], ['Ctrl/⌘ + Shift + G', 'Ungroup selected objects'], ['Shift + click', 'Add or remove an object from the selection'], ['Ctrl/⌘ + S', 'Save'], ['Arrow keys', 'Move the selected objects or node on the canvas'], ['Shift + Arrow keys', 'Move in one-unit steps'], ['Delete / Backspace', 'Remove the selected objects or node on the canvas'], ['End', 'Place the selected object on the surface below'], ['Alt + drag', 'Bypass snapping']] },
  { group: 'View', items: [['Scroll wheel', 'Zoom in or out'], ['Space + drag', 'Pan'], ['Middle-button drag', 'Pan']] },
  { group: 'Number fields', items: [['Enter', 'Start editing / apply (leaving the field also applies)'], ['Esc', 'Cancel the current entry and resume navigation'], ['↑ / ↓ while editing', 'Step the value'], ['Shift + ↑ / ↓', 'Take larger steps'], ['Alt + ↑ / ↓', 'Step one unit']] },
]

/** Shortcut keys as keycaps; joining words and symbols stay plain text. */
function KeyCombo({ keys }: { keys: string }) {
  return <span className="inline-flex flex-wrap items-center gap-1">{keys.split(/( \+ | \/ | while editing)/).map((part, i) =>
    part === ' + ' || part === ' / ' || part === ' while editing' || /(click|drag|wheel)$/i.test(part)
      ? <span key={i}>{part.trim()}</span> : <Kbd key={i}>{part}</Kbd>)}</span>
}

function CanvasDiagram({ kind }: { kind: 'move' | 'resize' | 'node' }) {
  const shape = kind === 'node' ? '56,150 56,95 150,45 224,95 224,150' : '56,150 56,70 224,70 224,150'
  return <svg viewBox="0 0 280 190" className="builder-help-diagram" aria-hidden="true">
    <path className="help-grid" d="M0 30H280M0 70H280M0 110H280M0 150H280M20 0V190M60 0V190M100 0V190M140 0V190M180 0V190M220 0V190M260 0V190" />
    <polygon className="help-solid" points={shape} />
    {kind === 'move' ? <g className="help-ink-stroke"><path d="M105 109H175M140 84V134M105 109L114 100M105 109L114 118M175 109L166 100M175 109L166 118M140 84L131 93M140 84L149 93M140 134L131 125M140 134L149 125" /></g> : kind === 'resize' ? <>
      <path className="help-selection" d="M44 58H236V162H44Z" strokeDasharray="6 5" />
      {[[44, 58], [236, 58], [44, 162], [236, 162]].map(([x, y]) => <rect key={`${x}-${y}`} className="help-handle" x={x - 5} y={y - 5} width="10" height="10" />)}
      <path className="help-ink-stroke" d="M234 59L254 39M242 39H254V51" />
    </> : <>
      <polyline className="help-selection" points={shape + ' 56,150'} />
      {[[56, 150], [56, 95], [150, 45], [224, 95], [224, 150]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} className="help-node" cx={cx} cy={cy} r="5" />)}
      <path className="help-ink-stroke" d="M150 72V104M140 84L150 72L160 84" />
    </>}
  </svg>
}

function InspectorDiagram() {
  return <svg viewBox="0 0 640 200" className="builder-help-diagram builder-help-surface" aria-hidden="true">
    <path className="help-grid" d="M0 40H640M0 80H640M0 120H640M0 160H640M40 0V200M80 0V200M120 0V200M160 0V200M200 0V200M240 0V200M280 0V200M320 0V200M360 0V200M400 0V200M440 0V200M480 0V200M520 0V200M560 0V200M600 0V200" />
    <path className="help-solid" d="M0 164H180V144H280V184H360V164H640V200H0Z" />
    <rect className="help-object" x="192" y="40" width="64" height="64" />
    <path className="help-selection" strokeDasharray="6 5" d="M192 80H256V144H192Z" />
    <path className="help-ink-stroke" d="M304 58V130M294 118L304 130L314 118" />
    <rect className="help-object" x="456" y="100" width="64" height="64" />
    <path className="help-ink-stroke" d="M480 135L488 143L502 125" />
  </svg>
}

export function BuilderHelp({ tools, onClose }: {
  tools: readonly { id: Tool; group: string; label: string; help: string }[]
  onClose: () => void
}) {
  const [section, setSection] = useState<Section>('Canvas')
  const dialog = useRef<HTMLDialogElement>(null), close = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const previous = document.activeElement, node = dialog.current!
    node.showModal(); close.current?.focus()
    return () => {
      node.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={dialog} className="builder-help-dialog studio-dialog" aria-label="Level builder help" aria-modal="true"
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose() }}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.key === 'Escape') { event.preventDefault(); onClose() }
    }}>
    <header className="builder-help-heading flex flex-none items-center justify-between gap-4 border-b border-border px-6 py-3">
      <h2 className="m-0 text-lg leading-tight font-semibold tracking-tight">Help</h2>
      <Button size="sm" variant="ghost" ref={close} aria-label="Close help" title="Close help" onClick={onClose}><XIcon aria-hidden="true" />Close</Button>
    </header>
    <div className="builder-help-tabs flex flex-none flex-wrap gap-1 border-b border-border bg-muted px-6 py-2" role="tablist" aria-label="Help topics" onKeyDown={event => {
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? SECTIONS.length - 1 : -1
      if (next < 0) return
      event.preventDefault(); setSection(SECTIONS[next])
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next].focus()
    }}>
      {SECTIONS.map(name => <button key={name} role="tab" id={`builder-help-tab-${name}`} data-slot="tabs-trigger"
        className="inline-flex h-7 items-center rounded-md border border-transparent px-2.5 text-sm font-medium text-foreground/70 transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:border-border aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm" aria-controls={`builder-help-panel-${name}`} aria-selected={name === section} tabIndex={name === section ? 0 : -1} onClick={() => setSection(name)}>{name}</button>)}
    </div>
    {SECTIONS.map(name => <div key={name} id={`builder-help-panel-${name}`} role="tabpanel" aria-labelledby={`builder-help-tab-${name}`} hidden={section !== name} className="builder-help-content" tabIndex={0}>
      {name === 'Canvas' && <>
        <div className="builder-help-guides">
          <figure><CanvasDiagram kind="move" /><figcaption><h3>Move</h3><p>Choose Pointer and drag an object to move it.</p></figcaption></figure>
          <figure><CanvasDiagram kind="resize" /><figcaption><h3>Resize</h3><p>Select an object, then drag a square handle to change its size.</p></figcaption></figure>
          <figure><CanvasDiagram kind="node" /><figcaption><h3>Reshape</h3><p>Choose Node to drag terrain points. Click an edge to add a point.</p></figcaption></figure>
        </div>
        <dl className="builder-help-copy">
          <div><dt>Place objects</dt><dd>Choose a tool to preview its default size under the mouse or controller cursor on the canvas. Every tool follows the cursor horizontally and vertically. Snap aligns placement to the grid and catches nearby surfaces; Alt bypasses it. Click to place it or drag to set its size. Use Place on surface (End) to move a selected object onto a surface farther below. Keep placing leaves that tool active for the next object. Pointer and Node stay active until you switch tools.</dd></div>
          <div><dt>Terrain templates</dt><dd>Steps narrow and Steps wide in Terrain place five one-square rises, with one-square or two-square treads. Both have a stepped underside with a one-square overlap between steps. The top landing is two squares wide for narrow steps and three for wide steps. Click to place, then resize or reshape like any terrain.</dd></div>
          <div><dt>Back walls</dt><dd>Use Scenery → Back wall to draw a region. Select its outline or choose it in Level → World → Back walls, then use the normal Object controls. Drag its interior to move, square handles to resize, and round nodes to reshape. Node adds points on an edge; Delete removes a selected node. Name it and choose Day or Night under Behavior. Regions only affect the background and lighting, never physics.</dd></div>
          <div><dt>Rotate &amp; flip terrain</dt><dd>Select terrain to enable Rotate left, Rotate right, Flip horizontal, and Flip vertical in the top toolbar. Rotations turn 90° around the center, shifting inward if needed to fit the level. Rope anchors follow the shape. Other objects stay in place; attached ladders become independent when terrain rotates. Undo reverses each action.</dd></div>
          <div><dt>Terrain draw order</dt><dd>Select a terrain block and use Draw order in the Object inspector. Backward and Forward move one layer; Send to back and Bring to front move to either end. Overlapping blocks are selected from front to back. Drawing order is saved, supports Undo and Redo, and keeps collision and attachments unchanged.</dd></div>
          <div><dt>Overlapping objects</dt><dd>Click again at the same point to cycle through objects from front to back, including wall items inside water rectangles. Hold Shift to add or remove each object while keeping the rest of your selection. Dragging moves the current selection.</dd></div>
          <div><dt>Select &amp; save groups</dt><dd>Shift-click to add or remove objects. Drag from empty canvas to select objects inside a rectangle; Shift-drag adds to the selection. Group (Ctrl/⌘ + G) keeps selected objects together when saved. Click any member to select the group, then click a member again to select just that object. Drag a member while the group is selected to move the whole group. Ungroup (Ctrl/⌘ + Shift + G) releases its members. Grouping existing groups merges them. Space-drag or the middle mouse button pans.</dd></div>
          <div><dt>Wall terminals</dt><dd>With Pointer, drag a wire’s round wall jack to move it without moving the device. Alt bypasses Snap. Click a jack and use arrow keys to nudge it; Shift moves one unit. Its X/Y fields are under Wall terminal in the Object inspector. Reset terminal position, or Delete while the jack is focused, restores automatic placement. One custom position serves all wires for that item.</dd></div>
          <div><dt>Copy &amp; transform groups</dt><dd>Cut, Copy and Paste transfer selected objects between levels and browser tabs through the clipboard. Use Ctrl/⌘ + X, C and V, or the toolbar. A local copy remains available when browser clipboard access is blocked. Groups from another level paste near the center of the view. Pasted groups keep their layout, copied attachments and internal switch connections. Start and goal remain unique and are excluded from copies. Rotate and flip are enabled when every selected object is terrain and transform the whole layout around its center. Each group edit uses one Undo step.</dd></div>
          <div><dt>Snap to fit</dt><dd>Choose 5-unit or 20-unit spacing with Grid beside Snap. Positions, sizes, terrain nodes and nudges use that spacing. Snap also catches nearby surfaces. Blue dashed guides mark the horizontal and vertical level center. Drag a selection to align its center or bounding edges; the guide turns solid when aligned. Groups use their combined bounds. Turn Snap off or hold Alt for free placement.</dd></div>
          <div><dt>Find your way</dt><dd>Fit level shows the whole map. Find start returns to the player. The overview in the corner also fits the level.</dd></div>
        </dl>
      </>}
      {name === 'Inspector' && <>
        <figure className="builder-help-feature"><InspectorDiagram /><figcaption><h3>Place on surface</h3><p>Drop an object onto the next clear surface below. The inspector shows whether it is supported, above a surface, or overlapping one.</p></figcaption></figure>
        <dl className="builder-help-copy">
          <div><dt>Level &amp; Object tabs</dt><dd>Level holds the name and filename, Type, World settings, and Timing for courses. Type switches between a Course, which ends at its exit, and a Facility area, which the robot leaves through level doors and bulkheads. Object groups controls into Behavior, Connections, Transform and Appearance, where relevant. Fold a section by its heading. Wall wiring and Object help start folded; selecting a wall jack opens its wiring controls. Selecting or placing an object opens Object. Switching tabs preserves the selection. Use Left and Right arrow keys to switch tabs when a tab has focus.</dd></div>
          <div><dt>Background &amp; lighting regions</dt><dd>Background chooses Indoor wall or Blue sky. Lighting layout chooses Whole level, with its familiar Night mode toggle, or Day and night regions. Outside regions sets Day or Night for uncovered space; each back wall can override it. An indoor day-lit upper area and a dark cave use Indoor wall, Day and night regions, Outside regions: Day, and a Night back wall below. Switch the background to Blue sky for an outdoor reveal with the same lighting. Switching modes retains your walls and lamps.</dd></div>
          <div><dt>Connection lists</dt><dd>Long lists scroll within their section and show how many items are connected. Filter connections by name to find a device. Filtering only changes the list; it preserves every connection.</dd></div>
          <div><dt>Shared toggles</dt><dd>In Toggle mode, use the + button beside Toggle group to create a shared state, or choose an existing group. Group starts applies to every member. Group settings holds its name and Delete toggle group; deleting makes its members independent.</dd></div>
          <div><dt>Object names</dt><dd>Give any object, including spotlights, a name. Press Enter or leave the field to apply it. Names appear in the inspector, object picker, connections and validation errors, and are saved with the level. Leave the name blank to restore its default label.</dd></div>
          <div><dt>Switch connections</dt><dd>Select a gate or a switched elevator, moving platform, exit, or spotlight and choose its inputs in Switched by. OR activates with any connected input, AND requires every connected input, and XOR requires exactly one active input. Reversed flips the result. With no inputs, an item stays off normally and on when reversed. You can also select a switch and choose its targets in Activates. Both views edit the same connections. Elevators, platforms, exits, and spotlights also support Always on.</dd></div>
          <div><dt>Relays</dt><dd>Enable Relay on a switched item to use its resulting on/off state as an input to other items. Relay is off by default; only enabled relays join pressure plates and coin switches in Switched by. Choose its outputs in Activates. Relay chains settle immediately; feedback loops show a wiring error. Outputs follow Logic and Reversed, independent of motion, gate safety holds or spotlight flicker. Turning Relay off clears its outputs. Always on removes both incoming and outgoing wiring and disables Relay. Undo restores these changes.</dd></div>
          <div><dt>Mounted pressure plates</dt><dd>Place a plate on an elevator or moving platform to attach it, or choose its Mount in the inspector. The plate travels with the platform and responds to the player, boxes and balls riding on it. Pressure, Switch and Toggle still work normally. Slide it along the top to reposition it, move it away or choose None to detach it. Moving or resizing the host carries the plate; deleting the host detaches it at its authored position. Coin switches stay on the wall.</dd></div>
          <div><dt>Level switches</dt><dd>In a facility area, place a Level switch from Mechanisms. In a course, place a Coin switch and set Counts to Levels completed. Set Levels required and connect it to a switched door or mechanism. Each course passed through its exit door counts once across all wings. Hatches and the escape route are excluded. A check mark identifies the numeric display.</dd></div>
          <div><dt>Coins and coin switches</dt><dd>Place coins from Collectibles and a coin switch from Mechanisms. Set Coins required and choose its connections. Numeric shows collected / required coins on a six-by-two-square digital face. Progress bar uses glowing LED cells and supports Horizontal or Vertical. Existing bars keep their size and orientation. Every collected coin counts toward every switch; a full switch stays active until restart. Coins and switches never block movement.</dd></div>
          <div><dt>Position &amp; size</dt><dd>Coordinates start at the bottom left of the map. Top measures the object’s top edge from the floor. Arrow keys navigate between fields; press Enter to edit, or click a field directly. Whole-number values preview as you type. Press Enter or leave the field to apply one undoable edit; Esc cancels it and returns to navigation. Fixed dimensions, such as a gate’s thickness, cannot be changed.</dd></div>
          <div><dt>Terrain &amp; materials</dt><dd>Square handles resize the whole shape; round nodes change its outline. Select a node and choose Bézier handles in the inspector, then drag the blue handles to curve its edges. Corner handles move independently; Smooth keeps them aligned; Symmetric also keeps their lengths equal. Straight removes both handles. A terrain shape must keep at least three nodes. Terrain and floor materials change appearance only. Appearance also offers Ground cover: None, Grass, Scrub or Moss. It follows exposed top edges and slopes, works indoors and outdoors, and never changes collision or grip.</dd></div>
          <div><dt>Object actions</dt><dd>Duplicate creates another copy. Delete removes the selection. Use Undo to reverse an edit. Start and goal are part of every time trial and cannot be deleted; a facility area has a start and no goal.</dd></div>
        </dl>
      </>}
      {name === 'Objects' && <dl className="builder-help-objects">
        {tools.filter(tool => tool.group !== 'Editing').map(tool => <div key={tool.id}>
          <dt><BuilderIcon kind={tool.id} />{tool.label}</dt><dd>{tool.help}{OBJECT_NOTES[tool.id] && ` ${OBJECT_NOTES[tool.id]}`}</dd>
        </div>)}
        <div><dt><BuilderIcon kind="goal" />Start &amp; exit</dt><dd>Select them on the canvas or in the inspector to move them. The exit has no built-in plate. It defaults to Always on; choose Switched to connect plates or coin switches. Flip horizontally mirrors the door and indicator. The clock stops when the player enters the open door.</dd></div>
      </dl>}
      {name === 'Levels' && <dl className="builder-help-copy">
        <div><dt>Name &amp; filename</dt><dd>Edit these in the Inspector’s Level tab. The level name suggests its filename unless you enter one yourself. A file is created on the first save. Changing a saved filename renames that file on the next save.</dd></div>
        <div><dt>Save &amp; test</dt><dd>Save level writes to the built-in collection. Save and Test starts the game directly for an unchanged saved level; edited or new levels are saved first. Return to builder brings you back to your draft.</dd></div>
        <div><dt>Library</dt><dd>Open a built-in level, create a new one, or use a level as a template. Saving writes directly to this checkout. Opening another level prompts you to save unsaved changes.</dd></div>
        <div><dt>Recycle bin</dt><dd>Deleted levels can be recovered from the library’s recycle bin. Permanent deletion and emptying the bin require confirmation.</dd></div>
        <div><dt>Map dimensions</dt><dd>Changing the height adds or removes space at the top; the floor stays at Y = 0. The width and height must leave room for your objects.</dd></div>
        <div><dt>Grade times</dt><dd>Set increasing A, B, C, and D deadlines in seconds. D should allow a realistic first run with purpose. A D or better unlocks the next course. After D expires the run becomes F: the wall clock dims at zero and time pickups turn grey. The player can keep exploring or restart.</dd></div>
      </dl>}
      {name === 'Shortcuts' && <div className="builder-help-shortcuts">
        {SHORTCUTS.map(group => <section key={group.group}><h3>{group.group}</h3><dl>{group.items.map(([keys, action]) => <div key={keys}><dt><KeyCombo keys={keys} /></dt><dd>{action}</dd></div>)}</dl></section>)}
      </div>}
      {name === 'Controller' && <div className="builder-help-shortcuts">
        <p>Use a standard Xbox, PlayStation, or compatible controller. Release held buttons and sticks after changing screens.</p>
        <dl>
          <div><dt>Y / △</dt><dd>Switch between the canvas cursor and the editor controls. Return to the last control you used.</dd></div>
          <div><dt>Left stick</dt><dd>Move the canvas cursor, or focus the control in that direction in the editor, Help, and Library. Navigation follows the visible layout and stops at an edge.</dd></div>
          <div><dt>A / ×</dt><dd>Activate a control or start editing a field. Press again to finish a number field; names and wall text open an on-screen keyboard. On the canvas, press to select or place; hold while moving to drag, resize, draw terrain, or edit a node. Release to apply one undoable edit.</dd></div>
          <div><dt>B / ○</dt><dd>Cancel a field entry and resume navigation, cancel a drag, or close a list or dialog. Otherwise switch between the canvas and the last focused control. Returning restores its inspector tab and keeps the selected object.</dd></div>
          <div><dt>D-pad</dt><dd>Focus the control in that direction. While editing a number, Up/Right increases it and Down/Left decreases it. On the canvas, nudge the selected object or node; during a drag, move the cursor precisely.</dd></div>
          <div><dt>Right stick</dt><dd>Pan the canvas. In the controls, scroll the focused panel.</dd></div>
          <div><dt>LT / L2 · RT / R2</dt><dd>Zoom out / in on the canvas.</dd></div>
          <div><dt>Left-stick click</dt><dd>Slow the cursor and bypass snapping while dragging. Use one-unit nudges and number-field steps.</dd></div>
          <div><dt>LB / L1 · RB / R1</dt><dd>Undo / redo outside dialogs.</dd></div>
          <div><dt>X / □</dt><dd>Duplicate the selected object on the canvas.</dd></div>
          <div><dt>View / Share · Menu / Options</dt><dd>Open Library / Save and Test. During a canvas drag, Menu first cancels the drag; press again to test.</dd></div>
          <div><dt>Inspector fields</dt><dd>Left / right changes a number; up / down moves to another control. A opens lists and an on-screen keyboard for names and wall text. B cancels; A confirms the selected list item or text-keyboard action.</dd></div>
        </dl>
        <p>Disconnecting the controller or leaving the window cancels an unfinished drag.</p>
      </div>}
    </div>)}
  </dialog>
}
