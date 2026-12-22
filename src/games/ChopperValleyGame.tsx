import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Radio } from 'lucide-react'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { fuelHint, powerHint } from './chopperValley/engine'
import { actionButton, chartButton, hoverButton, jumpButton, powerButton } from './chopperValley/buttons'
import { hoverBlocker, initialFlight, dt, step } from './chopperValley/flight'
import { valleyName as blackwood } from './chopperValley/blackwood'
import { pads as originalSites } from './chopperValley/valley'
import {
  flightCamera,
  flightLook,
  footCamera,
  orbitPilot,
  fixedRotation,
  behind,
  followRotation,
  framing,
  groundFollow,
  nextZoom,
} from './chopperValley/view'
import { createRenderer } from './chopperValley/renderer'
import { cottageRooms } from './chopperValley/lakeBuildings'
import { schoolSession, stations, type School } from './chopperValley/training'
import { Logbook } from './chopperValley/Logbook'
import { FLIGHT_PIXEL_SIZES, flightCanvasSizer, storedPixelSize, storePixelSize } from './chopperValley/resolution'
import { AdaptiveLighting } from './jumping/adaptiveLighting'
import { instruments, instrumentScale, type HudMessage } from './chopperValley/hud'
import {
  collectivePosition,
  createInput,
  isNeutral,
  onFoot,
  truckSteer,
  truckThrottle,
} from './chopperValley/input'
import { rotorSound } from './chopperValley/audio'
import { practiceSession, workingSession } from './chopperValley/autosave'
import { preview } from './chopperValley/story/book'
import { visitAngle, visitCaption } from './chopperValley/story/practice'
import { atDesk, atHome, boardGoal, type WorkingFlight } from './chopperValley/workingDay'
import { rescueAction } from './chopperValley/rescue'
import { incomingMessage, jobGoal, jobHint, jobSite, jobSites, jobVia, routeWind } from './chopperValley/jobs'
import { balance, currentNotice, fuelBill, money, phaseOfDay, sunlightLost, wakeTime } from './chopperValley/daybook'
import { lightLevel } from './chopperValley/lights'
import { ease } from './chopperValley/gait'
import { JobBoard, type Desk } from './chopperValley/JobBoard'
import { ConversationPanel } from './chopperValley/ConversationPanel'
import type { Conversation, TalkInput } from './chopperValley/conversation'
import './chopperValley/flight.css'

type Menu = 'Flying' | 'Paused' | 'Stopped' | 'Graphics unavailable' | 'Book' | 'Sleeping' | 'Logbook'
const defaults = {
  wind: 0,
  passengers: 0,
  follow: true,
  steep: false,
  wide: false,
  sound: true,
}
export default function ChopperValleyGame({
  onExit,
  region,
  start,
  working = false,
  onChooseValley,
}: {
  start: number
  working?: boolean
  onChooseValley: () => void
  onExit: () => void
  region?: import('./chopperValley/region').Region
}) {
  const training = !!region?.training
  const landingSites = region?.pads ?? (working ? jobSites() : originalSites)
  const valleyName = region?.name ?? blackwood
  const footStart = working || (training && stations[start].yaw !== undefined)
  const world = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null)
  const [menu, setMenu] = useState<Menu>('Flying')
  const [reason, setReason] = useState('')
  const [driving, setDriving] = useState(false)
  const [hover, setHover] = useState<'off' | 'on' | 'ground' | 'blocked'>('ground')
  const [lamp, setLamp] = useState<'off' | 'on' | 'hidden'>('hidden')
  const lampSwitch = useRef(() => {})
  const [descent, setDescent] = useState('')
  const [onFootMode, setOnFootMode] = useState(footStart)
  const [engineOff, setEngineOff] = useState(true)
  const [intro, setIntro] = useState(true)
  const [message, setMessage] = useState<HudMessage>()
  const [conversation, setConversation] = useState<Conversation>()
  const respond = useRef<(choice: TalkInput) => void>(() => {})
  const [controllerActive, setControllerActive] = useState(false)
  const [settings, setSettings] = useState(() => ({ ...defaults, pixelSize: storedPixelSize() }))
  const [autoPixelSize, setAutoPixelSize] = useState<number>()
  const [showPixels, setShowPixels] = useState(false)
  const [book, setBook] = useState<{ desk: Desk; flight: WorkingFlight; warning: string }>()
  const [log, setLog] = useState<School>()
  const [coach, setCoach] = useState<ReturnType<School['guidance']>>()
  const schoolActions = useRef({ open() {}, close() {}, choose: (() => {}) as (id: string) => void })
  const [account, setAccount] = useState('')
  const [task, setTask] = useState('')
  const [radio, setRadio] = useState('')
  const curtain = useRef<HTMLDivElement>(null)
  const deskActions = useRef<{
    open: (desk: Desk) => void
    track: (index: number) => void
    confirm: (desk: Desk, recover: boolean) => void
  }>({ open() {}, track() {}, confirm() {} })
  const pixelLabel = settings.pixelSize ? `${settings.pixelSize}×` : autoPixelSize ? `Auto (${autoPixelSize}×)` : 'Auto'
  const options = useRef(settings)
  const actions = useRef<{ pause: () => void; toggleHover: () => void; fly: (reset: boolean) => void }>({
    pause: () => {},
    toggleHover: () => {},
    fly: () => {},
  })
  const change = useCallback((next: Partial<typeof settings>) => {
    options.current = { ...options.current, ...next }
    setSettings(options.current)
  }, [])
  function cyclePixels() {
    const index = FLIGHT_PIXEL_SIZES.indexOf(options.current.pixelSize)
    const pixelSize = FLIGHT_PIXEL_SIZES[(index + 1) % FLIGHT_PIXEL_SIZES.length]
    change({ pixelSize })
    storePixelSize(pixelSize)
  }
  const cycleFromKeyboard = useEffectEvent(cyclePixels)
  useEffect(() => {
    const canvas = world.current!,
      hud = overlay.current!,
      c = hud.getContext('2d')!
    let renderer: ReturnType<typeof createRenderer> | undefined
    // A replay can batch world draws between checkpoints while the
    // controller, flight clock, view and instruments continue in real time.
    const { flightRendering } = window as Window & {
      flightRendering?: { paused: boolean; pending?: () => void }
    }
    const resolution = new AdaptiveLighting()
    const resize = flightCanvasSizer(canvas, c)
    let audio: ReturnType<typeof rotorSound> | undefined
    let silentContext: AudioContext | undefined
    const practice = working && import.meta.env.DEV ? practiceSession(new URLSearchParams(location.search).get('practice')) : undefined
    const session = working ? practice ?? workingSession() : undefined
    const school = training && region ? schoolSession(region, start) : undefined
    let lastCoach: ReturnType<School['guidance']>
    const createFlight = () => {
      if (school) return school.flight
      if (session) return session.flight
      const flight = initialFlight(region, start, true)
      if (!region) flight.rooms = cottageRooms()
      return flight
    }
    let mode: Menu = 'Flying',
      f = createFlight(),
      // Editor rehearsals open mid-conversation. Keep both faces visible.
      rotation = behind(f.pilot.mode !== 'seated' ? f.pilot.yaw : f.yaw) + (f.conversation ? 1.08 : 0),
      acc = 0,
      last = 0,
      frame = 0,
      speedZoom = 0
    const visiting = import.meta.env.DEV && practice && preview?.resident
    if (visiting) rotation = visitAngle(practice.flight, rotation)
    let orbit = footCamera(rotation)
    if (working && f.time < wakeTime) rotation = orbit.rotation = orbit.steering = 0
    let overhead = false
    let overheadHeld = false
    let overheadBlend = 0
    let look = flightLook(school?.id === 'start' && !footStart)
    let steep = options.current.steep
    let easeOverhead = flightCamera()
    let followGround = groundFollow()
    function toggleOverhead() {
      if (f.pilot.mode === 'seated') overhead = !overhead
    }
    let destination = session ? jobSite(session.flight) : training ? -1 : start === 1 ? 0 : 1
    let lastMark = school?.target()
    let followJob = !!session
    let waking = working && atHome(f) && f.time < 10
    const cyclePad = () => {
      followJob = false
      destination = destination === landingSites.length - 1 ? -1 : destination + 1
    }
    let interact = false,
      vehicle = false,
      faceJump = false,
      jumpHeld = false,
      actionHeld = false
    let triggerHeld = false, whistle = false
    let talk: TalkInput | undefined
    let showingTalk: Conversation | undefined
    let leftHeld = false, rightHeld = false, leaving = false
    respond.current = choice => {
      if (mode === 'Flying' && f.conversation) {
        talk = choice
        hud.focus({ preventScroll: true })
      }
    }
    let vehicleHeld = false,
      jobsHeld = false,
      lightHeld = false,
      hoverHeld = false,
      toggleHover = false
    let active: string | undefined,
      armed = false,
      menuHeld = false,
      showIntro = true
    let sample = createInput()
    let waiting = ''
    let displayed: HudMessage | undefined
    let pixelTimer = 0
    let sleepTimer = 0
    let lastAccount = '', lastTask = '', lastRadio = ''
    function hidePixels() {
      window.clearTimeout(pixelTimer)
      pixelTimer = 0
      setShowPixels(false)
    }
    const keys = new Set<string>()
    const fullMoon = !region && !training && new URLSearchParams(location.search).get('night') === 'full'
    const dark = () => session ? ease(sunlightLost(session.flight.day, f.time)) > lightLevel : fullMoon
    function switchLamp() {
      if (mode === 'Flying' && (f.pilot.mode === 'seated' || f.pilot.mode === 'driving')) keys.add('lightPress')
    }
    lampSwitch.current = switchLamp
    function sound() {
      if (options.current.sound && window.AudioContext) {
        try {
          audio ??= rotorSound(silentContext, f.aircraft.blades)
          silentContext = undefined
          audio.resume()
        } catch {
          // An unavailable output device must not interrupt controller polling.
          options.current = { ...options.current, sound: false }
          setSettings(options.current)
        }
      }
    }
    function screen(next: Menu) {
      talk = undefined
      f.conversation = undefined
      if (session && next !== 'Flying' && next !== 'Sleeping' && next !== 'Book') session.save()
      resolution.suspend()
      hidePixels()
      mode = next
      setMenu(next)
      keys.clear()
      f.engine.cutoffTime = 0
      f.engine.idlePress = 0
      if (f.engine.stage === 'starting') f.engine.stage = 'off'
      f.pilot.travel.lift = f.pilot.travel.buffer = 0
      toggleHover = faceJump = vehicle = interact = whistle = false
      sample = createInput()
      waiting = ''
      armed = false
      acc = 0
      last = 0
      audio?.update(f, false)
    }
    function pause() {
      if (mode === 'Flying') screen('Paused')
    }
    function fly(reset: boolean) {
      if (mode === 'Graphics unavailable') return
      if (reset) {
        resolution.reset()
        const dream = !!(school && f.crash)
        school?.reset(dream)
        f = createFlight()
        if (school) {
          destination = -1
          if (curtain.current) curtain.current.style.opacity = dream ? '1' : '0'
        }
        setDriving(false)
        const walking = f.pilot.mode !== 'seated'
        setOnFootMode(walking)
        rotation = working ? 0 : behind(walking ? f.pilot.yaw : f.yaw)
        orbit = footCamera(rotation)
        overhead = false
        overheadBlend = 0
        look = flightLook()
        if (options.current.steep) change({ steep: false })
        easeOverhead = flightCamera()
        followGround = groundFollow()
        speedZoom = 0
        setReason('')
        showIntro = true
        setIntro(true)
        if (session) {
          followJob = true
          waking = true
          destination = jobSite(session.flight)
          if (curtain.current) curtain.current.style.opacity = '1'
        }
      }
      sound()
      screen('Flying')
      hud.focus({ preventScroll: true })
    }
    function requestHover() {
      if (mode === 'Flying' && f.pilot.mode === 'seated' && !f.grounded) toggleHover = true
    }
    actions.current = { pause, fly, toggleHover: requestHover }
    function openLog() {
      if (!school || f.crash || (mode !== 'Flying' && mode !== 'Paused')) return
      screen('Logbook')
      setLog(school)
    }
    schoolActions.current = {
      open: openLog,
      close() {
        school?.dismiss()
        fly(false)
      },
      choose(id) {
        school?.select(id)
        fly(true)
      },
    }
    function signalDispatch(before?: string) {
      const call = session?.flight.day.transmission
      if (!call || call === before || !options.current.sound) return
      // Check-in or accepting a fare can be the player's first input.
      sound()
      audio?.radio()
    }
    function openBook(desk: Desk) {
      if (!session || f.crash || (mode !== 'Flying' && mode !== 'Paused')) return
      if (desk === 'Job board') {
        waking = false
        const before = session.flight.day.transmission
        session.board('open')
        signalDispatch(before)
      } else session.save()
      screen('Book')
      setBook({ desk, flight: session.flight, warning: session.warning })
    }
    deskActions.current = {
      open: openBook,
      track(index) {
        const before = session?.flight.day.transmission
        if (!session?.board(index)) return
        signalDispatch(before)
        followJob = true
        destination = jobSite(session.flight)
        fly(false)
      },
      confirm(desk, recover) {
        if (!session) return
        if (desk === 'Turn in') session.sleep(recover)
        else session.restart()
        screen('Sleeping')
        if (curtain.current) curtain.current.style.opacity = '1'
        sleepTimer = window.setTimeout(() => fly(true), 540)
      },
    }
    function down(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (school && e.code === 'KeyJ') {
        if (mode === 'Logbook') schoolActions.current.close()
        else openLog()
        return
      }
      if (session && e.code === 'KeyJ') {
        if (mode === 'Book') fly(false)
        else openBook('Job board')
        return
      }
      if (e.code === 'KeyV' && (mode === 'Flying' || mode === 'Paused')) {
        cycleFromKeyboard()
        if (mode === 'Flying') {
          setShowPixels(true)
          window.clearTimeout(pixelTimer)
          pixelTimer = window.setTimeout(hidePixels, 1500)
        }
        return
      }
      if (e.code === 'KeyP' && mode === 'Paused') {
        fly(false)
        return
      }
      if (e.code === 'KeyR' && (mode === 'Stopped' || (school && mode === 'Paused'))) {
        fly(true)
        return
      }
      if (mode !== 'Flying') return
      if (f.conversation) {
        if (e.code === 'Escape' || e.code === 'KeyQ' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault()
          talk = e.code === 'ArrowLeft' ? 'previous' : e.code === 'ArrowRight' ? 'next' : 'leave'
          return
        }
      } else if (e.code === 'KeyT' && f.pilot.mode === 'walking') {
        talk = 'open'
        return
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        pause()
        return
      }
      if (e.code === 'KeyQ' && f.pilot.mode === 'seated' && f.cargo?.line) keys.add('releaseCargo')
      if (e.code === 'KeyH') requestHover()
      if (e.code === 'KeyL') switchLamp()
      if (e.code === 'KeyF' && f.pilot.mode === 'seated') keys.add(e.code)
      if (e.code === 'KeyI' && f.pilot.mode === 'seated') {
        sound()
        keys.add('powerPress')
        keys.add(e.code)
      }
      if (e.code === 'KeyM') cyclePad()
      if (e.code === 'KeyO') toggleOverhead()
      if (e.code === 'KeyE') {
        sound()
        interact = true
      }
      if (e.code === 'KeyX' && f.pilot.mode === 'walking') {
        sound()
        keys.add('actionPress')
      }
      if (e.code === 'KeyG' && session && f.pilot.mode === 'walking') keys.add('carryPress')
      if (e.code === 'KeyZ' && session && !f.conversation && f.pilot.mode === 'walking') {
        sound()
        keys.add('dogPress')
      }
      if (e.code === 'KeyC' || e.code.startsWith('Shift')) keys.add(e.code)
      if (f.pilot.mode !== 'seated' && (e.code === 'Space' || e.code === 'KeyQ')) {
        e.preventDefault()
        keys.add(e.code)
        if (e.code === 'Space') keys.add('jumpPress')
        if (e.code === 'KeyQ' && f.pilot.travel.mode === 'rappel') keys.add('dropPress')
      }
      if (e.code === 'KeyR') {
        if (session) openBook('Restart day')
        else fly(true)
        return
      }
      if (
        ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        e.preventDefault()
        keys.add(e.code)
        sound()
      }
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    function chartHeld(pad?: Gamepad) {
      const onFoot = f.pilot.mode !== 'seated' && f.pilot.mode !== 'driving'
      return keys.has('KeyC') || !!pad?.buttons[chartButton(onFoot).index]?.pressed
    }
    function controller() {
      let pads: Gamepad[] = []
      try {
        pads = [...(navigator.getGamepads?.() ?? [])].filter(
          (p): p is Gamepad => !!p?.connected && p.mapping === 'standard',
        )
      } catch {
        /* Keyboard only */
      }
      const id = (p: Gamepad) => p.index + ':' + p.id
      const pad = pads.find((p) => id(p) === active) ?? pads[0]
      const key = pad && id(pad)
      const pressed = !!pad?.buttons[9]?.pressed
      if (active !== key) {
        if (active) pause()
        leaving = false
        active = key
        setControllerActive(!!key)
        armed = false
        menuHeld = pressed
      }
      if (pressed && !menuHeld && document.hasFocus() && !document.hidden) {
        if (mode === 'Paused') fly(false)
        else pause()
      }
      menuHeld = pressed
      if (!pad || mode !== 'Flying') return
      if (!armed) armed = isNeutral(pad)
      const jobs = !!pad.buttons[12]?.pressed
      if (armed && jobs && !jobsHeld) {
        if (school) openLog()
        else if (session) openBook('Job board')
      }
      jobsHeld = jobs
      const light = !!pad.buttons[13]?.pressed
      if (armed && light && !lightHeld) switchLamp()
      lightHeld = light
      const left = !!pad.buttons[14]?.pressed
      const right = !!pad.buttons[15]?.pressed
      if (armed && left && !leftHeld) {
        if (f.conversation) talk = 'previous'
        else if (session && f.pilot.mode === 'walking') keys.add('dogPress')
      }
      if (armed && right && !rightHeld && f.pilot.mode === 'walking') talk = f.conversation ? 'next' : 'open'
      leftHeld = left
      rightHeld = right
      // Keep B out of crouch/drop until the dismissing press is released.
      if (!pad.buttons[1]?.pressed) leaving = false
      else if (armed && f.conversation && !leaving) {
        leaving = true
        talk = 'leave'
      }
      const bumper = !!pad.buttons[hoverButton.index]?.pressed
      if (armed && bumper && !hoverHeld) requestHover()
      hoverHeld = bumper
      const viewButton = !!pad.buttons[11]?.pressed
      if (armed && viewButton && !overheadHeld) toggleOverhead()
      overheadHeld = viewButton
      const door = !!pad.buttons[3]?.pressed
      if (armed && door && !vehicleHeld) {
        if (chartHeld(pad)) cyclePad()
        else vehicle = true
      }
      vehicleHeld = door
      const trigger = !!pad.buttons[7]?.pressed
      if (armed && trigger && !triggerHeld && session && f.pilot.mode === 'walking') {
        if (rescueAction(f) === 'Whistle') whistle = true
        else keys.add('carryPress')
      }
      triggerHeld = trigger
      const action = !!pad.buttons[actionButton.index]?.pressed
      if (armed && action && !actionHeld && f.pilot.mode === 'walking') keys.add('actionPress')
      actionHeld = action
      // Only a press that began on foot can extend a jump. Keep short taps
      // across polls between physics steps, even beside an interaction.
      const jump = !!pad.buttons[jumpButton.index]?.pressed
      if (!jump || f.pilot.mode !== 'walking') faceJump = false
      if (armed && jump && !jumpHeld) {
        if (f.pilot.mode === 'seated' && f.cargo?.line) keys.add('releaseCargo')
        if (f.pilot.mode === 'walking') {
          faceJump = true
          keys.add('jumpPress')
        }
      }
      jumpHeld = jump
      return armed ? pad : undefined
    }
    function graphics() {
      try {
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
        if (!gl || gl.isContextLost()) throw Error('WebGL 2 is needed to fly.')
        renderer = createRenderer(gl, region, working ? 'cycle' : fullMoon)
        if (session && session.resumed && !f.grounded && mode === 'Flying') screen('Paused')
        if (mode === 'Graphics unavailable') screen(f.stopped ? 'Stopped' : 'Paused')
      } catch (error) {
        setReason(String(error))
        screen('Graphics unavailable')
      }
    }
    function lost(e: Event) {
      e.preventDefault()
      renderer = undefined
      setReason('Waiting for WebGL 2 to reconnect.')
      screen('Graphics unavailable')
    }
    const save = () => session?.save()
    const hidden = () => {
      if (document.hidden) pause()
    }
    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      if (!renderer) return
      const pad = controller()
      const refuel = f.pilot.mode === 'seated' && (keys.has('KeyF') || !!pad?.buttons[1]?.pressed)
      const { wide, wind: ambient, passengers, sound: enabled } = options.current
      const wind = session ? routeWind(session.flight, ambient) : ambient
      const w = window.innerWidth,
        h = window.innerHeight
      if (!w || !h) return
      const resized = resize(
        w,
        h,
        window.devicePixelRatio || 1,
        resolution.reduced,
        options.current.pixelSize,
      )
      if (resized) {
        setAutoPixelSize(resized.autoSize)
        // Reserve at least the height of the pickup speedometer even on a short screen.
        const height = Math.max(60, 90 * instrumentScale(w, h))
        hud.parentElement!.style.setProperty('--instrument-height', height + 'px')
      }
      if (mode === 'Flying') {
        if (steep !== options.current.steep) {
          steep = options.current.steep
          look.view.elevation = undefined
        }
        // At 120 Hz controller polling is still useful, but avoid submitting
        // identical geometry twice between the 60 Hz flight steps.
        const firstFrame = !last
        if (f.time === 0 && active) f.lever = 0
        // Round elapsed time to the nearest flight tick. A 16.6/16.7 ms
        // display cadence must not alternate between zero and two steps.
        acc = firstFrame ? dt / 2 : acc + Math.min(0.1, (now - last) / 1000)
        last = now
        if (!firstFrame && !resized && acc < dt) return
        // Count presented frames, excluding the extra controller polls at 120 Hz.
        if (!document.hidden) resolution.observe(now)
        while (acc >= dt) {
          acc -= dt
          const input = sample(keys, f.lever, armed ? pad : undefined)
          waiting = input.waitForRelease
            ? 'Release RT to switch from keys'
            : pad &&
                input.collectiveTarget === undefined &&
                pad.buttons[7]?.value > 0.05 &&
                !input.lever
              ? 'Squeeze RT to match collective'
              : ''
          const power = keys.delete('powerPress') || keys.has('KeyI') || !!pad?.buttons[powerButton.index]?.pressed
          const inTruck = f.pilot.mode === 'driving'
          const outside = f.pilot.mode !== 'seated'
          const looking = !!input.look && f.pilot.mode === 'walking' && f.pilot.travel.mode === 'ground' && !f.kit.transfer && !f.hose.transfer
          const inspecting = looking || !!orbit.eye
          const walk = outside ? onFoot(keys, inspecting ? orbit.rotation : orbit, pad, f.pilot.travel.mode) : undefined
          if (walk && leaving) walk.drop = false
          // A hidden reply must never be chosen while reading the chart.
          const readingChart = f.pilot.mode === 'walking' && chartHeld(pad)
          const action = keys.delete('actionPress') && !readingChart
          const carry = keys.delete('carryPress') && !readingChart && !inspecting && !f.conversation
          const callDaisy = keys.delete('dogPress') && !readingChart && !inspecting && !f.conversation
          if (readingChart) {
            interact = false
            talk = undefined
          }
          if (!audio && pad && (power || vehicle || interact || action || callDaisy || whistle || walk?.x || walk?.y || input.lever || input.collectiveTarget)) sound()
          if (walk && inTruck) Object.assign(walk, { across: truckSteer(keys, pad), throttle: truckThrottle(keys, pad) })
          if (walk && keys.delete('dropPress')) walk.drop = true
          if (walk && (keys.delete('jumpPress') || (pad && faceJump))) walk.jump = true
          const wasHovering = f.autoHover
          const running = f.engine.stage === 'running'
          if (inspecting) {
            faceJump = false
            keys.delete('Space')
          }
          const controls = { ...input, releaseCargo: keys.delete('releaseCargo'), walk, interact, action, callDaisy, carry, talk, whistle, vehicle, toggleHover, toggleLight: keys.delete('lightPress'), inspecting, power }
          talk = undefined
          if (session) {
            const desk = !f.conversation && (interact || action) && atDesk(f, waking)
            if (desk) {
              openBook(desk === 'bed' ? 'Turn in' : 'Job board')
              break
            }
            const before = session.flight.day.transmission
            session.tick(controls, ambient)
            signalDispatch(before)
            if (f.crash && (f.stopped || f.time - f.crash.start > 2.8)) {
              session.restart()
              fly(true)
              break
            }
          } else if (school) {
            school.tick(controls, wind)
            if (f.crash && (f.stopped || f.time - f.crash.start > 2.8)) {
              fly(true)
              break
            }
            if (school.cue && enabled) audio?.signal(school.cue)
            if (school.awarded) {
              openLog()
              break
            }
          } else step(f, controls, wind, passengers)
          toggleHover = false
          if ((wasHovering && !f.autoHover && f.engine.stage === 'running') || (!running && f.engine.stage === 'running' && !outside)) {
            // Start manual flight with a fresh collective input, even if
            // RT was held through the power-up or released in hover.
            sample = createInput()
            keys.clear()
            armed = false
          }
          if (inTruck !== (f.pilot.mode === 'driving')) setDriving(!inTruck)
          vehicle = interact = whistle = false
          if (outside !== (f.pilot.mode !== 'seated')) {
            if (!outside) orbit = look.leave(options.current.follow ? rotation : fixedRotation, steep)
            setOnFootMode(!outside)
            sample = createInput()
            if (outside) {
              // A held run trigger or movement key must never lift the helicopter.
              keys.clear()
              armed = false
            }
          }
          if (walk) orbitPilot(orbit, f, walk, options.current.follow && !f.conversation, dt, looking, options.current.steep)
          if (f.pilot.mode !== 'seated') {
            overhead = false
            if (look.view.tilt || look.view.close) look.step(undefined, dt, { leaving: true })
          } else if (outside) {
            look.board(orbit, options.current.follow ? rotation : fixedRotation, options.current.steep)
          } else look.step(input.look, dt, {
            stickTilt: overhead ? 0 : input.cameraTilt,
            parked: f.engine.stage === 'off' && !overhead,
            steep,
          })
          overheadBlend = easeOverhead(overhead && !input.look, dt)
          rotation = followRotation(rotation, f.yaw, dt)
          speedZoom = nextZoom(f, speedZoom, dt)
          if (showIntro && (!f.grounded || school && f.engine.stage === 'running')) {
            showIntro = false
            setIntro(false)
          }
          if (f.stopped) {
            setReason(f.stopped)
            screen('Stopped')
            break
          }
        }
        audio?.update(f, enabled && !f.stopped)
      } else if (!resized) return
      const view = framing(
        f,
        speedZoom,
        w,
        h,
        wide,
        options.current.steep,
        f.pilot.mode !== 'seated' ? orbit.rotation : options.current.follow ? rotation : undefined,
        f.pilot.mode !== 'seated' ? orbit.tilt : 0,
        overheadBlend,
        followGround,
        f.pilot.mode === 'seated' || look.view.tilt || look.view.close ? look.view : undefined,
        orbit.eye,
      )
      const blocked = hoverBlocker(f)
      const hoverHint = blocked && f.hoverHintUntil > f.time ? 'Auto-hover · ' + blocked : ''
      const stage = f.engine.stage
      const fuelMessage = f.pilot.mode === 'seated' && !f.crash ? fuelHint(f, !!active, refuel) : ''
      const engineHint = f.pilot.mode === 'seated' && !f.crash &&
        !(school && stage === 'running' && school.id !== 'free') &&
        !(showIntro && (stage === 'off' || stage === 'running')) &&
        (!f.touchdown || f.time - f.touchdown > 2.5 || (stage !== 'running' && stage !== 'stopping'))
          ? powerHint(f, !!active)
          : ''
      const desk = session && atDesk(f, waking)
      if (waking && (!atHome(f) || desk === 'board')) waking = false
      const deskHint = desk && !(desk === 'bed' && waking) ?
        (active ? actionButton.label : 'E') + (desk === 'bed' ? '  Turn in' : '  Job board') : ''
      const hint =
        mode !== 'Flying'
          ? ''
          : fuelMessage || hoverHint || f.pilot.feedback || deskHint
            ? fuelMessage || hoverHint || f.pilot.feedback || deskHint
            : active && !armed
              ? 'Release controls to fly'
              : engineHint || (f.autoHover && f.pilot.mode === 'seated' && !refuel && !f.cargo?.line
                ? !f.hoverAnchor
                  ? 'Auto-hover · Settling'
                  : (active ? 'Y / △' : 'E') + '  Rappel · 25 m line'
                : waiting)
      const chart = mode === 'Flying' && chartHeld(pad)
      const pickup = !f.autoHover && waiting && pad ? collectivePosition(pad.buttons[7]?.value ?? 0) : undefined
      if (session && followJob) destination = jobSite(session.flight)
      const lesson = school?.target()
      if (lesson !== lastMark) {
        lastMark = lesson
        destination = -1
      }
      const target = refuel && !f.grounded ? 0 : destination
      const mark = !refuel && target < 0 ? lesson : undefined
      const via = session && followJob && !refuel ? jobVia(session.flight) : undefined
      const goal = chart || refuel || f.conversation || f.crash || f.stopped ? undefined :
        session && followJob ? boardGoal(session.flight) ?? jobGoal(session.flight, landingSites[target], via) :
        mark?.onFoot || f.pilot.mode === 'seated' ? mark : undefined
      if (flightRendering?.paused) {
        flightRendering.pending = () => renderer?.draw(f, view, wind, resolution.reduced, goal)
      } else renderer.draw(f, view, wind, resolution.reduced, goal)
      const next = instruments(c, f, view, passengers, hint, target, chart, pickup, !!active, region, !!pixelTimer, mark, via)
      if (school) {
        const guide = chart ? undefined : school.guidance(!!active)
        if (guide?.heading !== lastCoach?.heading || guide?.prompt !== lastCoach?.prompt || guide?.progress !== lastCoach?.progress)
          setCoach(lastCoach = guide)
        hud.dataset.lesson = school.id
        hud.dataset.leg = String(school.leg)
        hud.dataset.passed = String(school.book.completed.length)
        hud.dataset.aircraft = f.aircraft.name
        hud.dataset.x = f.x.toFixed(2)
        hud.dataset.y = f.y.toFixed(2)
        hud.dataset.z = f.z.toFixed(2)
      }
      // Most frames repeat the same prompt. Only update React when its content changes.
      const speaking = chart ? undefined : f.conversation
      if (speaking !== showingTalk) setConversation(showingTalk = speaking)
      if (
        next?.text !== displayed?.text ||
        next?.tone !== displayed?.tone ||
        next?.detail !== displayed?.detail ||
        next?.softLanding !== displayed?.softLanding
      ) {
        displayed = next
        setMessage(next)
      }
      if (f.rooms) {
        hud.dataset.room = f.rooms.name
        hud.dataset.storey = String(f.rooms.level)
      }
      if (session) {
        const { day } = session.flight
        hud.dataset.carry = f.carry?.move?.kind ?? (f.carry ? 'carrying' : 'none')
        const phase = phaseOfDay(day, f.time)
        const notice = currentNotice(day, f.time)
        const call = day.jobs.find(job => job.offer === 'radio' && job.id === day.transmission)
          ?? day.jobs.find(job => job.offer === 'radio')
        const incoming = call && !f.crash && !chart ? incomingMessage(call) : ''
        const account = (practice?'Practice · ':'')+'Day ' + day.morning.number + ' · ' + phase + ' · ' + money(balance(day), true)
          + (wind >= 0.5 ? ' · W ' + Math.round(wind) + ' m/s' : '')
        const task = (f.time<7 && session.warning) || (visiting && !f.crash && visitCaption(session.flight,visiting.id)) || (f.crash ? '' :
          day.dream && f.time < 5 ? 'Just a bad dream. It’s morning again.' :
          notice ? notice :
          day.record.advisory ? day.record.advisory :
          f.time < wakeTime || (atHome(f) && day.dusk !== null) ? '' :
          f.engine.refuelling ? 'Fuel today · ' + money(fuelBill(day), true) :
          day.dusk !== null ? 'Off duty · Sleep at your cabin southwest of Dispatch' :
          day.finished != null ? 'Last job done · Head home to Riverside' :
          day.selected < 0 ? call ? '' : day.checkedIn !== undefined && day.jobs.every(j => j.paid || j.offer === 'standby')
            ? 'On standby · Listen for dispatch' : 'Check the job board · ' + (active ? 'D-pad ↑' : 'J') :
          jobHint(session.flight, day.jobs[day.selected]))
        if (account !== lastAccount) setAccount(lastAccount = account)
        if (task !== lastTask) setTask(lastTask = task)
        if (incoming !== lastRadio) setRadio(lastRadio = incoming)
        hud.dataset.day = String(day.morning.number)
        hud.dataset.phase = phase
        hud.dataset.cash = String(balance(day))
        hud.dataset.jobs = String(day.jobs.filter(j => j.paid).length)
      }
      if (curtain.current && mode !== 'Sleeping') {
        const close = f.crash ? (f.time - f.crash.start - 1.24) / .76 : session || f.dreaming ? 1 - f.time / .69 : 0
        curtain.current.style.opacity = String(Math.min(1, Math.max(0,close)))
      }
      hud.dataset.kit = f.kit.transfer?.action ?? f.kit.place
      hud.dataset.hose = f.hose.transfer?.action ?? f.hose.place
      if (!region) {
        hud.dataset.truckSpeed = f.truck.speed.toFixed(2)
        hud.dataset.truckX = f.truck.x.toFixed(2)
        hud.dataset.truckY = f.truck.y.toFixed(2)
      }
      const status = f.grounded || f.crash ? 'ground' : f.autoHover ? 'on' : blocked ? 'blocked' : 'off'
      if (hud.dataset.hover !== status) {
        hud.dataset.hover = status
        setHover(status)
      }
      const driving = f.pilot.mode === 'driving'
      const lightOn = driving ? f.truck.headlights : f.searchlight
      const light = (dark() || lightOn) && (f.pilot.mode === 'seated' || driving) && !f.crash ?
        (lightOn ? 'on' : 'off') : 'hidden'
      if (hud.dataset.light !== light) {
        hud.dataset.light = light
        setLamp(light)
      }
      if (hud.dataset.engine !== stage) {
        hud.dataset.engine = stage
        setEngineOff(stage === 'off')
      }
      hud.dataset.rpm = f.rpm.toFixed(3)
      hud.dataset.fuel = f.engine.fuel.toFixed(3)
      hud.dataset.cutoff = f.engine.cutoffTime.toFixed(2)
      hud.dataset.pilot = f.pilot.mode
      const motion = f.pilot.travel.mode
      const descent = f.pilot.travel.parachute ? 'Parachute' : motion === 'rappel' ? 'On line' : ''
      if (hud.dataset.descent !== descent) {
        hud.dataset.descent = descent
        setDescent(descent)
      }
      hud.dataset.motion = motion
      hud.dataset.pilotZ = f.pilot.z.toFixed(2)
      hud.dataset.pilotX = f.pilot.x.toFixed(2)
      hud.dataset.pilotY = f.pilot.y.toFixed(2)
      const hintState = next ? 'active' : ''
      if (hud.dataset.hint !== hintState) hud.dataset.hint = hintState
      hud.dataset.flight = f.stopped ? 'stopped' : f.crash ? 'crashing' : f.grounded ? 'landed' : 'flying'
      const chartMode = chart ? 'valley' : 'local'
      if (hud.dataset.chart !== chartMode) hud.dataset.chart = chartMode
      hud.dataset.pad = mark?.site.name ?? landingSites[target]?.name ?? ''
      hud.dataset.clearance = view.clearance.toFixed(2)
      hud.dataset.collective = String(f.lever.toFixed(3))
      hud.dataset.heading = String(f.yaw.toFixed(3))
      hud.dataset.camera = view.transition > 0 && view.transition < 1 ? 'transition' : view.firstPerson ? 'first-person' : 'external'
      hud.dataset.rotation = view.rotation.toFixed(3)
      hud.dataset.elevation = Math.atan2(view.sin, view.cos).toFixed(3)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', pause)
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', hidden)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', graphics)
    frame = requestAnimationFrame((now) => {
      if (session) {
        setOnFootMode(f.pilot.mode !== 'seated')
        setDriving(f.pilot.mode === 'driving')
      }
      graphics()
      // Opening the audio device can stall the main thread for several
      // frames. Do it during startup, leaving playback gated on input.
      if (renderer && !audio && options.current.sound && window.AudioContext) {
        try {
          silentContext = new AudioContext()
        } catch {
          /* Retry on a user gesture. */
        }
      }
      tick(now)
    })
    return () => {
      save()
      window.clearTimeout(sleepTimer)
      cancelAnimationFrame(frame)
      if (flightRendering) flightRendering.pending = undefined
      window.clearTimeout(pixelTimer)
      renderer?.dispose()
      audio?.dispose()
      void silentContext?.close()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', pause)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', hidden)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', graphics)
    }
  }, [region, landingSites, start, change, training, footStart, working])
  const mapButton = chartButton(onFootMode && !driving)
  const paused = menu === 'Paused',
    error = menu === 'Graphics unavailable'
  return (
    <main className="chopper-valley" data-working={working || undefined} data-training={training || undefined}>
      <canvas ref={world} className="chopper-valley-world" aria-hidden="true" />
      <canvas ref={overlay} tabIndex={0} aria-label={training ? 'Kestrel Field flight school' : working ? 'Blackwood Valley' : 'Chopper Valley free flight'} />
      <header>
        <div>
          {!working && <strong>{training ? 'KESTREL FIELD' : 'CHOPPER VALLEY'}</strong>}
          {working ? account : driving ? (
            'Pickup'
          ) : descent ? (
            descent
          ) : onFootMode ? (
            'On foot'
          ) : (
            training ? 'Finch' : valleyName
          )}
          {!working && settings.wind > 0 && ' · W 4 m/s'}
          {settings.passengers > 0 && ' · Ballast'}
        </div>
        {menu === 'Flying' && (
          <span className="chopper-valley-flight-actions">
            {training && <button aria-keyshortcuts="J" onClick={() => schoolActions.current.open()}>
              {controllerActive ? '↑' : 'J'} · Logbook
            </button>}
            {working && <button aria-keyshortcuts="J" onClick={() => deskActions.current.open('Job board')}>
              {controllerActive ? '↑' : 'J'} · {radio ? 'Radio' : 'Jobs'}
            </button>}
            {lamp !== 'hidden' && <button aria-keyshortcuts="L" aria-pressed={lamp === 'on'}
              title={driving ? 'Headlights' : 'Searchlight · Requires engine power'} onClick={() => {
                lampSwitch.current()
                overlay.current?.focus({ preventScroll: true })
              }}>
              {controllerActive ? '↓' : 'L'} · {driving ? 'Lights' : 'Light'}{lamp === 'on' && ' ✓'}
            </button>}
            {!onFootMode && hover !== 'ground' && (
              <button
                aria-pressed={hover === 'on'}
                disabled={hover === 'blocked'}
                title={hover === 'blocked' ? 'Hold a steady, level hover first' : undefined}
                aria-keyshortcuts="H"
                onClick={() => {
                  actions.current.toggleHover()
                  overlay.current?.focus({ preventScroll: true })
                }}
              >
                {controllerActive ? hoverButton.label : 'H'} · Auto-hover{hover === 'on' && ' ✓'}
              </button>
            )}
            <button onClick={() => actions.current.pause()}>Ⅱ Pause</button>
          </span>
        )}
      </header>
      {training && menu === 'Flying' && coach && <output className="school-coach">
        <strong>{coach.heading}</strong>{coach.prompt}
        {coach.progress > 0 && <i style={{ width: coach.progress + '%' }} />}
      </output>}
      {conversation && menu === 'Flying' && (
        <ConversationPanel talk={conversation} controller={controllerActive} respond={choice => respond.current(choice)} />
      )}
      {working && menu === 'Flying' && (task || radio) && !conversation && (
        <output className="valley-task">
          {task}
          {radio && (
            <span className="valley-radio" role="status">
              <Radio size={16} /> <span>{radio}</span>
              <kbd>{controllerActive ? 'D-pad ↑' : 'J'} · Radio</kbd>
            </span>
          )}
        </output>
      )}
      {!conversation && menu === 'Flying' && (message || showPixels || (intro && !onFootMode)) && (
        <div className="chopper-valley-tip" data-tone={message?.tone}>
          {message ? (
            <>
              {message.tone === 'danger' && (
                <strong className="chopper-valley-danger">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M10.3 3a2 2 0 0 1 3.4 0l9.1 15.5A2 2 0 0 1 21.1 22H2.9a2 2 0 0 1-1.7-3.5Z" />
                    <path stroke="#a21910" strokeWidth="2.5" strokeLinecap="round" d="M12 9v4.5M12 18v.1" />
                  </svg>
                  Danger
                </strong>
              )}
              <div className="chopper-valley-prompt">
                {message.text.split(/ {4,}/).map((part, index) => <span key={index}>{part}</span>)}
              </div>
              {message.detail && <span data-soft={message.softLanding}>{message.detail}</span>}
            </>
          ) : !showPixels && (
            <div className="chopper-valley-intro">
              {engineOff ? (
                <>Hold <b>{controllerActive ? powerButton.label : 'I'}</b> to start the turbine</>
              ) : (
                <>
                  <b>{controllerActive ? 'RT / R2' : 'W'}</b>{' '}
                  {controllerActive
                    ? settings.passengers
                      ? 'Squeeze about three quarters'
                      : 'Squeeze just past halfway'
                    : 'Hold to raise collective'}{' '}
                  to lift off
                </>
              )}
              <br />
              <b>Left stick · Arrows</b> Tilt &nbsp; <b>Right stick ↔ · A D</b> Turn &nbsp;{' '}
              {engineOff ? <><b>{controllerActive ? 'Y / △' : 'E'}</b> Exit</> : 'Shut down before exit'}
            </div>
          )}
          {showPixels && <output>Pixel size · {pixelLabel}</output>}
        </div>
      )}
      {(working || training) && <div className="valley-curtain" ref={curtain} aria-hidden="true" />}
      {menu === 'Logbook' && log && <Logbook school={log} close={() => schoolActions.current.close()}
        choose={id => schoolActions.current.choose(id)} leave={onChooseValley} />}
      {menu === 'Book' && book && <JobBoard {...book} close={() => actions.current.fly(false)}
        track={i => deskActions.current.track(i)} confirm={recover => deskActions.current.confirm(book.desk, recover)} />}
      {menu !== 'Flying' && menu !== 'Book' && menu !== 'Logbook' && menu !== 'Sleeping' && (
        <KeyboardDialog
          globalMenu
          label="Chopper Valley"
          className={menu === 'Stopped' ? 'menu-overlay chopper-valley-wreck' : 'menu-overlay'}
          focusKey={menu}
          onClose={() => (paused ? actions.current.fly(false) : onExit())}
        >
          <section className="menu-surface">
            <div className="chopper-valley-brief" data-controller-scroll>
              <small>CHOPPER VALLEY / {valleyName.toUpperCase()}</small>
              <h2>{menu === 'Stopped' ? reason : menu}</h2>
              {menu === 'Stopped' ? null : error ? (
                <p>{reason}</p>
              ) : (
                <>
                  <dl>
                    {driving ? (
                      <>
                        <dt>Drive / reverse</dt>
                        <dd>RT / LT · W S</dd>
                        <dt>Steer</dt>
                        <dd>Left stick · A D</dd>
                        <dt>Brake</dt>
                        <dd>B · Space</dd>
                        <dt>Headlights</dt>
                        <dd>D-pad down · L</dd>
                        {working && <><dt>Job board</dt><dd>D-pad up · J</dd></>}
                        <dt>Exit</dt>
                        <dd>Stop, then Y / △ · E</dd>
                        <dt>Camera</dt>
                        <dd>Right stick ↔ Orbit</dd>
                      </>
                    ) : (
                      <>
                        <dt>Engine</dt>
                        <dd>{powerButton.label} · I · Hold to start or stop, tap for flight RPM</dd>
                        {working && <><dt>Job board</dt><dd>D-pad up · J</dd></>}
                        {training ? <>
                          <dt>Logbook</dt>
                          <dd>D-pad up · J · Choose a lesson or try the gym</dd>
                          <dt>Retry</dt>
                          <dd>Pause → Retry training · R</dd>
                        </> : <>
                          <dt>Lights</dt>
                          <dd>D-pad down · L · Pickup headlights or helicopter searchlight with engine power</dd>
                        </>}
                        <dt>Fuel</dt>
                        <dd>Hold B / ○ or F to find {landingSites[0].name}. Stop the rotors, then use {actionButton.label} or E at the pump and filler.</dd>
                        <dt>Autorotation</dt>
                        <dd>Hold {powerButton.label} or I for 2 s in flight to cut fuel. Release early to cancel.</dd>
                        <dt>Lift</dt>
                        <dd>RT / R2 · W S</dd>
                        <dt>Tilt</dt>
                        <dd>Left stick · Arrows</dd>
                        <dt>Turn</dt>
                        <dd>Right stick ↔ · A D</dd>
                        {!onFootMode && (
                          <>
                            <dt>Camera tilt</dt>
                            <dd>Right stick ↕</dd>
                            <dt>Free look</dt>
                            <dd>Hold LT / L2 · Right stick</dd>
                          </>
                        )}
                        <dt>Hover</dt>
                        <dd>{hoverButton.label} · H</dd>
                        <dt>Door</dt>
                        <dd>Y / △ · E to enter or exit</dd>
                        {region?.aircraft?.rearSeats !== false && <><dt>Rear door</dt><dd>{actionButton.label} · X to open or close</dd></>}
                        {working && <><dt>Tether</dt><dd>Attach on foot with {actionButton.label} or E · Release in flight with A / × or Q</dd></>}
                        <dt>Rappel</dt>
                        <dd>Y / △ · E · Left stick ↕ or S / W</dd>
                        <dt>Move</dt>
                        <dd>Left stick · WASD + Shift</dd>
                        <dt>Action</dt>
                        <dd>{actionButton.label} · E · Use, carry, talk or help</dd>
                        {working && <><dt>Call Daisy out</dt><dd>D-pad ← or Z beside a front door · She hops out on her own at Riverside</dd></>}
                        {working && <><dt>Carry patient</dt><dd>RT / R2 or G to lift or set down · {actionButton.label} or E at a rear door</dd></>}
                        {!region && <><dt>Conversation</dt><dd>← → Choose · X / E Ask · B / Q Leave · D-pad → or T to talk beside another action</dd></>}
                        <dt>Jump / vault</dt>
                        <dd>{jumpButton.label} · Space · Hold for height</dd>
                        <dt>Climb</dt>
                        <dd>{actionButton.label} or E to grab · ↑ ↓ to climb · B / Q to drop</dd>
                        <dt>{onFootMode ? 'Look' : 'Overhead'}</dt>
                        <dd>{onFootMode ? 'Right stick · Hold LT / L2 for first person' : 'R3 · O'}</dd>
                      </>
                    )}
                    <dt>Pad</dt>
                    <dd>Hold {mapButton.short}, tap Y · M</dd>
                    <dt>Map</dt>
                    <dd>Hold {mapButton.label} · C</dd>
                  </dl>
                  {driving ? (
                    <p>Carry the medical bag to the tailgate to stow it.</p>
                  ) : (
                    <>
                      <p>Squeeze RT halfway to hover empty. The white tick shows hover power.</p>
                      <p>Hold a steady, level hover to enable auto-hover. The line ends at 25 m. Press B / Q to let go. The parachute opens on long drops.</p>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="chopper-valley-actions">
              {!error && (
                <>
                  {paused && (
                    <button className="menu-button" onClick={() => actions.current.fly(false)}>
                      {onFootMode ? 'Resume' : 'Resume flight'}
                    </button>
                  )}
                  {training && (
                    <button className="menu-button" aria-keyshortcuts="R" onClick={() => actions.current.fly(true)}>
                      Retry training
                      <kbd aria-hidden="true">R</kbd>
                    </button>
                  )}
                  {paused && (
                    <>
                      {training && <button className="menu-button" aria-keyshortcuts="J" onClick={() => schoolActions.current.open()}>
                        Pilot logbook
                        <kbd aria-hidden="true">J</kbd>
                      </button>}
                      {working && <button className="menu-button" onClick={() => deskActions.current.open('Job board')}>
                        Job board
                      </button>}
                      <button className="menu-button" onClick={() => change({ follow: !settings.follow })}>
                        View · {settings.follow ? 'Follow' : 'Fixed'}
                      </button>
                      <button className="menu-button" onClick={() => change({ wide: !settings.wide })}>
                        Camera · {settings.wide ? 'Wide' : 'Close'}
                      </button>
                      {!driving && (
                        <button className="menu-button" onClick={() => change({ steep: !settings.steep })}>
                          Tilt preset · {settings.steep ? '45°' : '35°'}
                        </button>
                      )}
                      <button
                        className="menu-button"
                        aria-keyshortcuts="V"
                        title="Auto follows display scaling. Press V to cycle Auto, 1×, 2×, 3× and 4×"
                        onClick={cyclePixels}
                      >
                        Pixel size · {pixelLabel}
                        <kbd aria-hidden="true">V</kbd>
                      </button>
                      <button className="menu-button" onClick={() => change({ wind: settings.wind ? 0 : 4 })}>
                        {settings.wind ? 'West wind · 4 m/s' : 'Calm air'}
                      </button>
                      {!working && !training && <button
                        className="menu-button"
                        onClick={() => change({ passengers: settings.passengers ? 0 : 3 })}
                      >
                        {settings.passengers ? 'Ballast · Heavy' : 'Ballast · None'}
                      </button>}
                      <button className="menu-button" onClick={() => change({ sound: !settings.sound })}>
                        Sound · {settings.sound ? 'On' : 'Off'}
                      </button>
                    </>
                  )}
                  {!training && (
                    <button className="menu-button chopper-valley-reset" onClick={() => working ? deskActions.current.open('Restart day') : actions.current.fly(true)}>
                      {working ? 'Restart day' : 'Reset to ' + landingSites[start].name}
                    </button>
                  )}
                </>
              )}
              <button className="menu-button" onClick={onChooseValley}>
                Choose map and starting site
              </button>
              <button className="menu-button" onClick={onExit}>
                Back to arcade
              </button>
            </div>
          </section>
        </KeyboardDialog>
      )}
    </main>
  )
}
