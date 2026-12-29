import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import {
  ArrowLeft, BookOpen, Camera, ChevronRight, CircleHelp, ClipboardList, Gamepad2, Grid2X2,
  House, MapPin, Pause, Play, Radio, RotateCcw, Settings, Sunrise, Volume2,
} from 'lucide-react'
import { EnableSound } from './EnableSound'
import { SoundUnlock } from './soundUnlock'
import { Controls } from './chopperValley/Controls'
import { DevelopmentPanel } from './chopperValley/DevelopmentPanel'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { fuelHint, fuelStop, powerHint } from './chopperValley/engine'
import { actionButton, chartButton, developerKey, hoverButton, jumpButton, powerButton } from './chopperValley/buttons'
import { exchange } from './chopperValley/exchanges'
import { accident, readyToWake } from './chopperValley/fall'
import { hoverBlocker, initialFlight, dt, rimWarning, step } from './chopperValley/flight'
import { valleyName as blackwood } from './chopperValley/placeNames'
import { crewReady } from './chopperValley/tether'
import { chimneyTarget, lineLength, rig } from './chopperValley/rappel'
import { firmGround, returnToFirmGround } from './chopperValley/traversal'
import { pads as originalSites } from './chopperValley/valley'
import {
  aerialView,
  kitchenView,
  photoView,
  starlitView,
  tailgateView,
  spanView,
  fieldView,
  hoseView,
  millView,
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
import { loadScenery, type Scenery } from './chopperValley/installedScenery'
import { cottageRooms } from './chopperValley/lakeBuildings'
import { schoolSession, stations, type School } from './chopperValley/training'
import { getPlatform } from '../platform/runtime'
import { graphicsHelp, FlightClock, profiles, type GraphicsProfile } from './chopperValley/graphics'
import { Approaches, Logbook } from './chopperValley/Logbook'
import { exercise, type Exercise } from './chopperValley/exercises'
import { FLIGHT_PIXEL_SIZES, flightCanvasSizer, storedPixelSize, storePixelSize } from './chopperValley/resolution'
import { AdaptiveLighting } from './jumping/adaptiveLighting'
import { firstStepHint, hudScale, hudView, instruments, instrumentScale, type HudMessage } from './chopperValley/hud'
import { printPhoto, viewfinder } from './chopperValley/viewfinder'
import { fieldPrompt, fieldScope, lineGauge, spanPrompt, spanScope } from './chopperValley/lineInstruments'
import { surveying } from './chopperValley/fieldSurvey'
import { earlySurvey, lineSite, searching } from './chopperValley/lineSurvey'
import { surveyHint } from './chopperValley/lineWork'
import { weddingGoal, weddingHint, weddingCamera } from './chopperValley/wedding'
import { readPostcard } from './chopperValley/hotelPrint'
import { readKitchenNote } from './chopperValley/bakery'
import { latestPrint, millDesk } from './chopperValley/extraWork'
import { inMill, millFor } from './chopperValley/millStation'
import { missionRows, sameRows, trackedJobs, type MissionRow } from './chopperValley/trackedJobs'
import { landmarkHint, unmarkedFlight } from './chopperValley/landmarks'
import { exitGoal } from './chopperValley/buildings/exitGoal'
import type { Goal } from './chopperValley/goals'
import { MissionStrip, MissionUpdates } from './chopperValley/MissionStrip'
import type { MissionUpdate } from './chopperValley/daybook'
import { millInstruments } from './chopperValley/millInstruments'
import {
  collectivePosition,
  createInput,
  carriedPresses,
  freshInput,
  onFoot,
  truckSteer,
  truckThrottle,
} from './chopperValley/input'
import { rotorSound } from './chopperValley/audio'
import { dialogueCaption, radioCall, speech } from './chopperValley/speech'
import { createRumble, rumbleLevels, type RumbleLevel } from './chopperValley/rumble'
import { practiceSession, saveKey, summerSession, type BoardAction, type Recovery, type SaveProblem } from './chopperValley/autosave'
import type { Settlement, WinterAction } from './chopperValley/season'
import { movedIn } from './chopperValley/home'
import { shiftHint, shiftMark, visitingFriends } from './chopperValley/shiftGuide'
import { preview } from './chopperValley/story/book'
import { visitAngle, visitCaption } from './chopperValley/story/practice'
import { atDesk, atHome, bedtimeBlocker, boardGoal, wakingAtNight, type WorkingFlight } from './chopperValley/workingDay'
import { rescueAction } from './chopperValley/rescue'
import { startFreeNight } from './chopperValley/dailyLife'
import { freeFlightGuest } from './chopperValley/passenger'
import { holdToConfirm, interruption } from './chopperValley/holdActions'
import { drivingMark, incomingMessage, jobGoal, jobHint, jobSite, jobSites, jobVia, lastLanding, leavingHere, routeWind } from './chopperValley/jobs'
import { balance, currentNotice, isNight, notify, offDuty, phaseOfDay, standbyMessage, wakeTime } from './chopperValley/daybook'
import { JobBoard, type Desk } from './chopperValley/JobBoard'
import { MillOrders } from './chopperValley/SeasonDesk'
import { NewGame } from './chopperValley/NewGame'
import { DialogPad } from './chopperValley/DialogPad'
import { cycleFocus, openPanel } from './chopperValley/menuNavigation'
import './chopperValley/flight.css'

type Menu = 'Controls' | 'Settings' | 'Developer panel' | 'Flying' | 'Paused' | 'Stopped' | 'Graphics unavailable' | 'Book' | 'Sleeping' | 'Logbook' | 'Exercises' | 'New game' | 'Save conflict'
const preferencesKey = 'chopper-valley:preferences'
function initialSettings() {
  const settings = {
    wind: 0, passengers: 0, follow: true, steep: false,
    graphics: 'Quality' as GraphicsProfile,
    wide: false, sound: true, help: true, rumble: 'Low' as RumbleLevel, pixelSize: storedPixelSize(),
  }
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? 'null')
    if (typeof saved?.wide === 'boolean') settings.wide = saved.wide
    if (typeof saved?.sound === 'boolean') settings.sound = saved.sound
    if (typeof saved?.help === 'boolean') settings.help = saved.help
    if (rumbleLevels.includes(saved?.rumble)) settings.rumble = saved.rumble
    if (getPlatform().kind === 'desktop' && profiles.includes(saved?.graphics)) settings.graphics = saved.graphics
  } catch {
    // Play with the defaults when browser storage is unavailable.
  }
  return settings
}

type GameProps = {
  start: number
  fullMoon: boolean
  working?: boolean
  drill?: Exercise
  onChangeSite: () => void
  onMainMenu: () => void
  region?: import('./chopperValley/region').Region
}

type Failure = { message: string; working?: boolean; safeStop?: boolean }

// A failed simulation step may have left partially updated objects. Unmount
// that session and recreate it from storage. A save that fails as soon as it
// opens steps back to its safe stop, then to the morning, without asking.
export default function ChopperValleyGame(props: GameProps) {
  const [failure, setFailure] = useState<Failure>()
  const [attempt, setAttempt] = useState(0)
  const recovery = useRef<Recovery>(undefined)
  const retried = useRef(false)
  const recover = useCallback((from?: Recovery) => {
    recovery.current = from
    setFailure(undefined)
    setAttempt(n => n + 1)
  }, [])
  const failed = useCallback((failure: Failure, point?: Recovery, next?: Recovery) => {
    if (!next) return setFailure(failure)
    // Try the same save once more in case the first failure was a passing one.
    const again = point === 'live' && !retried.current
    retried.current = true
    recover(again ? point : next)
  }, [recover])
  if (!failure) return <FlightSession key={attempt} {...props} recovery={recovery} onFailure={failed} />
  return <main className="chopper-valley">
    <KeyboardDialog globalMenu focusKey="interrupted" label="Flight interrupted" className="menu-overlay valley-menu"
      onClose={props.onMainMenu}>
      <section className="menu-surface">
        <div className="valley-menu-heading"><h2>Flight interrupted</h2></div>
        <p role="alert">The game ran into a problem and stopped.{failure.working &&
          ` Your summer is safe. If reloading doesn’t help, ${failure.safeStop ? 'go back to your last safe stop or ' : ''}restart the morning. You’ll lose any work done after that.`}</p>
        <div className="valley-menu-list">
          <button className="valley-play" onClick={() => recover()}>
            <RotateCcw /> {failure.working ? 'Reload last save' : 'Restart flight'}
          </button>
          {failure.safeStop && <button onClick={() => recover('stop')}>
            <MapPin /> Return to last safe stop
          </button>}
          {failure.working && <button onClick={() => recover('morning')}>
            <Sunrise /> Restart this morning
          </button>}
          <button onClick={props.onMainMenu}><House /> Main menu</button>
        </div>
        <p><small>{failure.message}</small></p>
        <DialogPad back="Main menu" />
      </section>
    </KeyboardDialog>
  </main>
}

function FlightSession({
  onFailure,
  recovery,
  onMainMenu,
  region,
  start,
  fullMoon,
  working = false,
  drill,
  onChangeSite,
}: GameProps & {
  recovery: RefObject<Recovery | undefined>
  onFailure: (failure: Failure, point?: Recovery, next?: Recovery) => void
}) {
  const training = !!region?.training
  const trainingFlight = drill && exercise(drill)
  const freeFlight = !working && !training
  const landingSites = region?.pads ?? (working ? jobSites() : originalSites)
  const valleyName = region?.name ?? blackwood
  const footStart = working || (training && stations[start].yaw !== undefined)
  const world = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    header = useRef<HTMLElement>(null),
    missionPanel = useRef<HTMLOutputElement>(null),
    tip = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<Menu>('Flying')
  const [pauseAction, setPauseAction] = useState<Desk | 'Pilot logbook'>()
  const [pauseDay, setPauseDay] = useState<number>()
  const [firstEvening, setFirstEvening] = useState(false)
  const [saveProblem, setSaveProblem] = useState<SaveProblem>()
  const [reason, setReason] = useState('')
  const [driving, setDriving] = useState(false)
  const [climbing, setClimbing] = useState(false)
  const [hover, setHover] = useState<'off' | 'on' | 'ground' | 'blocked'>('ground')
  const [lamp, setLamp] = useState<'off' | 'on' | 'hidden'>('hidden')
  const lampSwitch = useRef(() => {})
  const [descent, setDescent] = useState('')
  const [onFootMode, setOnFootMode] = useState(footStart)
  const [engineOff, setEngineOff] = useState(true)
  const [intro, setIntro] = useState(true)
  const [message, setMessage] = useState<HudMessage>()
  const [firstStep, setFirstStep] = useState<ReturnType<typeof firstStepHint>>()
  const [controllerActive, setControllerActive] = useState(false)
  const [trapped, setTrapped] = useState(false)
  const [testResult, setTestResult] = useState('')
  const rumbleTest = useRef<(play: boolean) => void>(() => {})
  const [settings, setSettings] = useState(initialSettings)
  const [playback] = useState(() => new SoundUnlock())
  const [autoPixelSize, setAutoPixelSize] = useState<number>()
  const [showPixels, setShowPixels] = useState(false)
  const [book, setBook] = useState<{ desk: Desk; flight: WorkingFlight; warning: string; millOrders?: boolean; rehearsal?: boolean }>()
  const [log, setLog] = useState<School>()
  const [coach, setCoach] = useState<ReturnType<School['guidance']>>()
  const schoolActions = useRef({ open() {}, close() {}, choose: (() => {}) as (id: string) => void })
  const [account, setAccount] = useState('')
  const [task, setTask] = useState('')
  const [dialogueLine, setDialogueLine] = useState<ReturnType<typeof exchange>>()
  const [rows, setRows] = useState<MissionRow[]>([])
  const [updates, setUpdates] = useState<MissionUpdate[]>([])
  const changeJob = useRef(() => {})
  const [radio, setRadio] = useState('')
  const curtain = useRef<HTMLDivElement>(null)
  const [pageTime, setPageTime] = useState('')
  const deskActions = useRef<{
    open: (desk: Desk) => void
    track: (index: number) => void
    confirm: (desk: Desk, recover: boolean, choice?: Settlement, restart?: boolean) => void
    send: (action: BoardAction, stay?: boolean) => void
    keep: (action: WinterAction) => void
    pen: () => void
  }>({ open() {}, track() {}, confirm() {}, send() {}, keep() {}, pen() {} })
  const clickPen = useCallback(() => deskActions.current.pen(), [])
  const pixelLabel = settings.pixelSize ? `${settings.pixelSize}×` : autoPixelSize ? `Auto (${autoPixelSize}×)` : 'Auto'
  const options = useRef(settings)
  const actions = useRef<{
    pause: () => void
    back: () => void
    show: (panel: 'Controls' | 'Settings' | 'New game' | 'Paused' | 'Logbook' | 'Exercises') => void
    retry: () => void
    recoverWalker: () => void
    resolveSave: (choice: 'load' | 'keep') => void
    newGame: () => string | undefined
    skipEvening: () => void
    toggleHover: () => void
    say: (name: string, words: string) => void
    fly: (reset: boolean) => void
  }>({
    pause: () => {},
    back: () => {},
    show: () => {},
    retry: () => {},
    recoverWalker: () => {},
    resolveSave: () => {},
    newGame: () => undefined,
    skipEvening: () => {},
    toggleHover: () => {},
    say: () => {},
    fly: () => {},
  })
  const change = useCallback((next: Partial<typeof settings>) => {
    options.current = { ...options.current, ...next }
    setSettings(options.current)
    if (next.sound !== undefined || next.wide !== undefined || next.rumble !== undefined || next.help !== undefined || next.graphics !== undefined) {
      const { sound, wide, rumble, help, graphics } = options.current
      try {
        localStorage.setItem(preferencesKey, JSON.stringify({ sound, wide, rumble, help, graphics: getPlatform().kind === 'desktop' ? graphics : undefined }))
      } catch {
        // The change still applies to this flight.
      }
    }
  }, [])
  function cyclePixels(step = 1) {
    const index = FLIGHT_PIXEL_SIZES.indexOf(options.current.pixelSize)
    const pixelSize = FLIGHT_PIXEL_SIZES[(index + step + FLIGHT_PIXEL_SIZES.length) % FLIGHT_PIXEL_SIZES.length]
    change({ pixelSize })
    storePixelSize(pixelSize)
  }
  function cycleGraphics(step: number) {
    const index = profiles.indexOf(options.current.graphics)
    change({ graphics: profiles[(index + step + profiles.length) % profiles.length] })
  }
  function cycleRumble(step: number) {
    rumbleTest.current(false)
    const index = rumbleLevels.indexOf(options.current.rumble)
    change({ rumble: rumbleLevels[(index + step + rumbleLevels.length) % rumbleLevels.length] })
  }
  const sayOver = useCallback((name: string, words: string) => actions.current.say(name, words), [])
  function adjustSetting(step: number, current: Element | null) {
    if (!(current instanceof HTMLElement)) return false
    switch (current.dataset.menuId) {
      case 'sound': change({ sound: !settings.sound }); break
      case 'camera': change({ wide: !settings.wide }); break
      case 'help': change({ help: !settings.help }); break
      case 'pixels': cyclePixels(step); break
      case 'graphics': cycleGraphics(step); break
      case 'rumble': cycleRumble(step); break
      default: return false
    }
    return true
  }
  const cycleFromKeyboard = useEffectEvent(cyclePixels)
  useEffect(() => {
    const canvas = world.current!,
      hud = overlay.current!,
      c = hud.getContext('2d')!
    let renderer: ReturnType<typeof createRenderer> | undefined
    let flightContext: WebGL2RenderingContext | null = null
    // A replay can batch world draws between checkpoints while the
    // controller, flight clock, view and instruments continue in real time.
    const { flightRendering } = window as Window & {
      flightRendering?: { paused: boolean; pending?: () => void }
    }
    const resolution = new AdaptiveLighting()
    let profile = options.current.graphics
    const cadence = new FlightClock(dt)
    const rumble = createRumble()
    const resize = flightCanvasSizer(canvas, c)
    let audio: ReturnType<typeof rotorSound> | undefined
    let silentContext: AudioContext | undefined
    const practice = drill ? practiceSession(drill) :
      working && import.meta.env.DEV ? practiceSession(new URLSearchParams(location.search).get('practice')) : undefined
    const session = working ? practice ?? summerSession(undefined, recovery.current) : undefined
    const platform = getPlatform()
    const school = training && region ? schoolSession(region, start, platform.standalone ? platform.storage() : undefined) : undefined
    let lastCoach: ReturnType<School['guidance']>
    const createFlight = () => {
      if (school) return school.flight
      if (session) return session.flight
      const flight = initialFlight(region, start, true)
      if (fullMoon) startFreeNight(flight)
      if (!region) flight.rooms = cottageRooms()
      return flight
    }
    let mode: Menu = 'Flying',
      f = createFlight(),
      rotation = behind(f.pilot.mode !== 'seated' ? f.pilot.yaw : f.yaw),
      frame = 0,
      speedZoom = 0
    let currentPad: Gamepad | undefined
    let testNumber = 0
    function stopFeedback() {
      rumble.stop()
      testNumber++
      if (mode === 'Settings') setTestResult('')
    }
    rumbleTest.current = (play) => {
      stopFeedback()
      if (!play || mode !== 'Settings' || options.current.rumble === 'Off') return
      const number = testNumber
      setTestResult('Sending a test pulse…')
      void rumble.test(currentPad).then(message => {
        if (number === testNumber) setTestResult(message)
      })
    }
    // A rehearsal can load in a background tab with audio locked. Stage
    // the pair until the first input, then use the normal greeting action.
    const visiting = import.meta.env.DEV && practice && preview?.resident
    if (visiting) rotation = visitAngle(practice.flight, rotation)
    let orbit = footCamera(rotation)
    if (working && f.time < wakeTime && !f.day?.arrival) rotation = orbit.rotation = orbit.steering = 0
    let overhead = false
    let viewHeld = false, resetHeld = false
    let overheadBlend = 0
    let craneBlend = 0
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
    let leftHeld = false, rightHeld = false
    const confirm = holdToConfirm()
    let holdShown = 0
    let vehicleHeld = false,
      jobsHeld = false,
      lightHeld = false,
      hoverHeld = false,
      toggleHover = false
    let active: string | undefined,
      armed = false,
      sittingDown = false,
      carried = new Set<number>(),
      menuHeld = false,
      showIntro = true
    let sample = createInput()
    let waiting = ''
    let releaseHintUntil = 0
    let restingTrigger: number | undefined
    let rimHintUntil = 0
    let rimMessage = ''
    let exitHintUntil = 0
    const talk = speech()
    let displayed: HudMessage | undefined
    let lastStep: ReturnType<typeof firstStepHint>
    let lastWindowPrint: object | undefined
    let padHints = false
    let lastPadInput = 0
    let inputChosen = false
    function showPadHints(pad: boolean) {
      inputChosen = true
      if (padHints === pad) return
      padHints = pad
      setControllerActive(pad)
    }
    let pixelTimer = 0
    let sleepTimer = 0
    let lastAccount = '', lastTask = '', lastRadio = ''
    let lastLine: ReturnType<typeof exchange>
    let replyPress: number | undefined
    let replyTap: { until: number; start: number; onFoot: boolean } | undefined
    let lastRows: MissionRow[] = []
    let lastUpdates: MissionUpdate[] = []
    function hidePixels() {
      window.clearTimeout(pixelTimer)
      pixelTimer = 0
      setShowPixels(false)
    }
    const keys = new Set<string>()
    function switchLamp() {
      if (mode === 'Flying' && (f.pilot.mode === 'seated' || f.pilot.mode === 'driving')) keys.add('lightPress')
    }
    lampSwitch.current = switchLamp
    function sound() {
      if (options.current.sound && window.AudioContext) {
        try {
          audio ??= rotorSound(silentContext, f.aircraft.blades, playback)
          silentContext = undefined
          audio.resume()
        } catch {
          // An unavailable output device must not interrupt controller polling.
          options.current = { ...options.current, sound: false }
          setSettings(options.current)
        }
      }
    }
    let fromPause = false
    function screen(next: Menu) {
      stopFeedback()
      fromPause = mode === 'Paused'
      if (next === 'Controls') {
        const travel = f.pilot.travel
        setClimbing(!['ground', 'air', 'vault', 'swim'].includes(travel.mode))
      }
      if (next === 'Flying') setPauseAction(undefined)
      if (next === 'Paused') setTrapped(!!firmGround(f))
      if (next === 'Paused' || next === 'Save conflict' || next === 'New game') setPauseDay(practice ? undefined : session?.flight.day.morning.number)
      f.conversation = undefined
      audio?.hush()
      if (session && mode === 'Flying' && next !== 'Flying' && next !== 'Sleeping' && next !== 'Book') session.save()
      resolution.suspend()
      cadence.reset()
      hidePixels()
      mode = next
      setMenu(next)
      keys.clear()
      replyTap = replyPress = undefined
      f.engine.cutoffTime = 0
      f.engine.idlePress = 0
      if (f.pilot.rappel) delete f.pilot.rappel.release
      if (f.engine.stage === 'starting') f.engine.stage = 'off'
      f.pilot.travel.lift = f.pilot.travel.buffer = 0
      toggleHover = faceJump = vehicle = interact = whistle = false
      sample = createInput()
      waiting = ''
      armed = false
      audio?.update(f, false)
    }
    function pause() {
      // A Menu button held through focus loss or the Steam overlay must
      // see a release before it can resume the flight.
      menuHeld = true
      if (mode === 'Flying') screen('Paused')
      else if (mode === 'Settings') stopFeedback()
    }
    let lastProblem: SaveProblem | undefined
    function syncSaving() {
      const problem = session?.problem
      if (lastProblem === problem) return
      lastProblem = problem
      setSaveProblem(problem)
      if (problem?.kind === 'conflict' && mode !== 'Graphics unavailable') {
        window.clearTimeout(sleepTimer)
        screen('Save conflict')
      }
    }
    function storage(event: StorageEvent) {
      if (!session || practice || (event.key !== saveKey && event.key !== null)) return
      session.checkForChanges()
      syncSaving()
    }
    function fly(reset: boolean, stayPaused = false) {
      if (mode === 'Graphics unavailable') return
      if (session?.problem?.kind === 'conflict') return screen('Save conflict')
      if (reset) {
        resolution.reset()
        const dream = !!(school && accident(f))
        school?.reset(dream)
        f = createFlight()
        if (school) {
          destination = -1
          if (curtain.current) curtain.current.style.opacity = dream ? '1' : '0'
        }
        setDriving(f.pilot.mode === 'driving')
        const walking = f.pilot.mode !== 'seated'
        setOnFootMode(walking)
        rotation = working && f.time < wakeTime && !f.day?.arrival ? 0 : behind(walking ? f.pilot.yaw : f.yaw)
        orbit = footCamera(rotation)
        overhead = false
        overheadBlend = 0
        craneBlend = millFor(f)?.operating ? 1 : 0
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
          waking = atHome(f) && (f.time < 10 || wakingAtNight(session.flight.day, f.time))
          destination = jobSite(session.flight)
          if (curtain.current) curtain.current.style.opacity = f.time < wakeTime || wakingAtNight(session.flight.day, f.time) ? '1' : '0'
        }
      }
      if (session?.flight.day.shift?.final && !session.onLastDrive) {
        screen('Book')
        setBook({ desk: 'Turn in', flight: session.flight, warning: session.warning, rehearsal: !!practice })
        return
      }
      if (stayPaused) return screen('Paused')
      sound()
      screen('Flying')
      hud.focus({ preventScroll: true })
    }
    function requestHover() {
      if (mode === 'Flying' && f.pilot.mode === 'seated' && !f.grounded) toggleHover = true
    }
    // A guide, board or logbook opened from pause returns there. A direct
    // shortcut from the game returns to play, with any press that closed it ignored.
    function back() {
      if (fromPause && mode !== 'Paused') screen('Paused')
      else fly(false)
    }
    function wakeUp() {
      screen('Sleeping')
      if (curtain.current) curtain.current.style.opacity = '1'
      sleepTimer = window.setTimeout(() => fly(true), 540)
    }
    function endFirstEvening(skip: boolean) {
      if (!session) return
      const next = session.firstNight(skip)
      syncSaving()
      if (next !== f) wakeUp()
    }
    function newGame() {
      if (!session || practice || mode !== 'New game') return
      const error = session.newGame()
      if (!error) wakeUp()
      return error
    }
    function resolveSave(choice: 'load' | 'keep') {
      if (!session || mode !== 'Save conflict') return
      const resolved = session.resolveConflict(choice)
      syncSaving()
      // Don't start an airborne save until the pilot is ready at the controls.
      if (resolved) fly(session.flight !== f, true)
    }
    function retry() {
      if (!practice) return
      practice.restart()
      fly(true)
    }
    function recoverWalker() {
      if (mode !== 'Paused' || session?.problem?.kind === 'conflict' || !returnToFirmGround(f)) return
      session?.save()
      fly(false)
    }
    actions.current = { pause, fly, retry, recoverWalker, back, show: screen, newGame, skipEvening: () => endFirstEvening(true), say: callOver, resolveSave, toggleHover: requestHover }
    function callOver(name: string, words: string) {
      if (!options.current.sound || mode !== 'Book') return
      sound()
      audio?.say(radioCall(name, words))
    }
    function openLog() {
      if (!school || accident(f) || (mode !== 'Flying' && mode !== 'Paused')) return
      setPauseAction(mode === 'Paused' ? 'Pilot logbook' : undefined)
      screen('Logbook')
      setLog(school)
    }
    schoolActions.current = {
      open: openLog,
      close() {
        school?.dismiss()
        back()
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
    function openBook(desk: Desk, millOrders = false) {
      if (!session || accident(f) || (mode !== 'Flying' && mode !== 'Paused')) return
      if (session.problem?.kind === 'conflict') return screen('Save conflict')
      if (session.onLastDrive) {
        session.endDrive()
        return fly(true)
      }
      const { day } = session.flight
      if (day.arrival) {
        if (desk === 'Turn in') {
          const why = bedtimeBlocker(session.flight)
          if (why) return notify(day, f.time, why)
          endFirstEvening(false)
        } else if (desk === 'Job board' && mode === 'Flying') notify(day, f.time, 'Kit · Nothing on the board tonight. Jobs start in the morning.')
        return
      }
      if (desk === 'Job board' || (desk === 'Turn in' && session.flight.day.shift)) {
        const before = session.flight.day.transmission
        session.board(desk === 'Job board' ? 'open' : 'report')
        signalDispatch(before)
      } else session.save()
      setPauseAction(mode === 'Paused' ? desk : undefined)
      screen('Book')
      setBook({ desk, flight: session.flight, warning: session.warning, rehearsal: !!practice, millOrders: millOrders && millDesk(f) === 'orders' })
    }
    deskActions.current = {
      open: openBook,
      pen() {
        if (options.current.sound && mode === 'Book') audio?.pen()
      },
      track(index) {
        const before = session?.flight.day.transmission
        if (!session?.board(index)) return
        signalDispatch(before)
        followJob = true
        destination = jobSite(session.flight)
        fly(false)
      },
      send(action, stay) {
        if (!session) return
        const before = session.flight.day.transmission
        const ok = session.board(action)
        signalDispatch(before)
        syncSaving()
        if (session.problem?.kind === 'conflict') return
        if (!ok || stay) {
          const { flight, warning } = session
          setBook(open => ({ desk: open?.desk ?? 'Job board', flight, warning, rehearsal: !!practice }))
          return
        }
        followJob = true
        destination = jobSite(session.flight)
        fly(false)
      },
      confirm(desk, recover, choice, restart) {
        if (!session) return
        if (desk === 'Turn in' && !restart) session.sleep(recover, choice)
        else session.restart()
        syncSaving()
        if (session.problem?.kind === 'conflict') return
        if (session.flight === f) {
          setBook({ desk, flight: session.flight, warning: session.warning, rehearsal: !!practice })
          return
        }
        wakeUp()
      },
      keep(action) {
        if (!session) return
        if (action === 'reply') sound()
        const result = session.winter(action)
        syncSaving()
        if (session.problem?.kind === 'conflict') return
        if (result !== f) wakeUp()
        else setBook({ desk: 'Turn in', flight: result, warning: session.warning, rehearsal: !!practice })
      },
    }
    function switchJob() {
      if (!session || mode !== 'Flying' || accident(f) || session.problem?.kind === 'conflict') return
      const book = f.day?.shift?.orders
      if (book?.mill?.operating || book?.camera.open) return
      const other = trackedJobs(session.flight)?.find(leg => !leg.focused && !leg.held)
      if (!other || !session.board(other.index < 0 ? 'follow-extra' : other.index)) return
      followJob = true
      destination = jobSite(session.flight)
      syncSaving()
    }
    changeJob.current = switchJob
    function down(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (mode === 'Flying' && /^(Key[A-Z]|Arrow.+|ShiftLeft|ShiftRight|Space|Comma|Period|BracketLeft|BracketRight|Backslash)$/.test(e.code))
        showPadHints(false)
      if (import.meta.env.DEV && developerKey(e)) {
        e.preventDefault()
        if (mode === 'Developer panel') back()
        else if (mode === 'Flying' || mode === 'Paused') screen('Developer panel')
        return
      }
      if (import.meta.env.DEV && mode === 'Developer panel') return
      if (school && e.code === 'KeyJ') {
        if (mode === 'Logbook') schoolActions.current.close()
        else openLog()
        return
      }
      if (session && e.code === 'KeyJ') {
        if (mode === 'Book') back()
        else openBook('Job board')
        return
      }
      if (e.code === 'KeyV' && (mode === 'Flying' || mode === 'Settings')) {
        cycleFromKeyboard()
        if (mode === 'Flying') {
          setShowPixels(true)
          window.clearTimeout(pixelTimer)
          pixelTimer = window.setTimeout(hidePixels, 1500)
        }
        return
      }
      if (e.code === 'KeyP' && (mode === 'Paused' || mode === 'Settings' || mode === 'Controls')) {
        fly(false)
        return
      }
      if (e.code === 'KeyR' && practice && (mode === 'Paused' || mode === 'Flying')) {
        if (!e.repeat) retry()
        return
      }
      if (e.code === 'KeyR' && (mode === 'Stopped' || (school && mode === 'Paused'))) {
        fly(true)
        return
      }
      if (mode !== 'Flying') return
      if (e.code === 'Escape' || e.code === 'KeyP') {
        pause()
        return
      }
      if (e.code === 'KeyE' || e.code === 'KeyQ') keys.add('held' + e.code)
      if (e.code === 'KeyQ' && f.pilot.mode === 'seated' && (f.cargo?.line || crewReady(f))) keys.add('releaseCargo')
      if (e.code === 'KeyH') requestHover()
      if (e.code === 'KeyL') switchLamp()
      if (e.code === 'KeyF' && f.pilot.mode === 'seated') keys.add(e.code)
      if (e.code === 'KeyI' && f.pilot.mode === 'seated') {
        sound()
        keys.add('powerPress')
        keys.add(e.code)
      }
      if (e.code === 'KeyM') cyclePad()
      if (e.code === 'KeyT' && session) {
        switchJob()
      }
      if (e.code === 'Space' && f.pilot.mode === 'seated' && f.day &&
          (f.day.shift?.orders.active || searching(f.day.jobs[f.day.selected]) || earlySurvey(f) || surveying(f))) {
        e.preventDefault()
        keys.add('cameraPress')
      }
      if (e.code === 'KeyB' && f.lineLens) keys.add('closeLens')
      if (f.lineLens?.field && e.code.startsWith('Arrow')) {
        e.preventDefault()
        keys.add('aim' + e.code)
        return
      }
      if (f.lineLens && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        // A single tap moves the finder, even if released between ticks.
        // Keep it out of the smoothed cyclic when the lens closes.
        e.preventDefault()
        keys.add(e.code === 'ArrowLeft' ? 'pickLeft' : 'pickRight')
        return
      }
      if (e.code === 'Backslash' && f.pilot.mode === 'seated') look.reset()
      if (e.code === 'KeyO') toggleOverhead()
      if (e.code === 'KeyB' && f.pilot.mode === 'walking') keys.add(e.code)
      if (e.code === 'Space' && keys.has('KeyB') && f.pilot.mode === 'walking' && f.pilot.travel.mode === 'ground') {
        e.preventDefault()
        keys.add('zoomPress')
        return
      }
      if (e.code === 'KeyE') {
        sound()
        interact = true
        if (millFor(f)?.operating) keys.add(e.code)
      }
      if (e.code === 'KeyX' && lastLine?.reply) {
        sound()
        replyPress = lastLine.until
      } else if (e.code === 'KeyX' && f.pilot.mode === 'walking') {
        sound()
        keys.add(e.code)
        keys.add('actionPress')
      }
      if (e.code === 'KeyG' && session && f.pilot.mode === 'walking') keys.add('carryPress')
      if (e.code === 'KeyZ' && session && f.pilot.mode === 'walking') {
        sound()
        keys.add('dogPress')
      }
      if (e.code === 'KeyC' || e.code.startsWith('Shift')) keys.add(e.code)
      if (f.pilot.mode !== 'seated' && (e.code === 'Space' || e.code === 'KeyQ')) {
        e.preventDefault()
        keys.add(e.code)
        if (e.code === 'Space') keys.add('jumpPress')
        if (e.code === 'KeyQ') keys.add('dropPress')
      }
      if (e.code === 'KeyR') {
        if (session) openBook('Restart day')
        else if (school || accident(f)) fly(true)
        return
      }
      if (
        ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Comma', 'Period', 'BracketLeft', 'BracketRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        e.preventDefault()
        keys.add(e.code)
        sound()
      }
    }
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code)
      keys.delete('aim' + e.code)
      keys.delete('held' + e.code)
    }
    function chartHeld(pad?: Pick<Gamepad, 'buttons'>) {
      const onFoot = f.pilot.mode !== 'seated' && f.pilot.mode !== 'driving'
      return keys.has('KeyC') || ((!replyTap || onFoot) && !!pad?.buttons[chartButton(onFoot).index]?.pressed)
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
      const connected = pads.find((p) => id(p) === active) ?? pads[0]
      currentPad = connected
      const key = connected && id(connected)
      const pressed = !!connected?.buttons[9]?.pressed
      if (active !== key) {
        if (active) pause()
        active = key
        lastPadInput = 0
        if (!key || !inputChosen) showPadHints(!!key)
        armed = false
        menuHeld = pressed
      }
      if (pressed && !menuHeld && document.hasFocus() && !document.hidden) {
        if (mode === 'Paused' || mode === 'Settings' || mode === 'Controls') fly(false)
        else pause()
      }
      menuHeld = pressed
      if (!connected || mode !== 'Flying') return
      const arriving = !armed
      if (arriving) {
        // The sticks work straight away. So does the collective, which
        // picks up from the lever, unless RT was held on foot.
        carried = carriedPresses(connected, f.pilot.mode === 'walking' || sittingDown)
        sittingDown = false
        armed = true
      }
      const pad = freshInput(connected, carried)
      // Plugging in a pad or holding a steady trigger is not a new input.
      let signal = 0
      for (let i = 0; i < 4; i++) {
        const value = pad.axes[i]
        if (Math.abs(value) > .22) signal |= 1 << (i * 2 + Number(value > 0))
      }
      for (let i = 0; i < 17; i++) {
        if (pad.buttons[i]?.pressed || pad.buttons[i]?.value > .12) signal |= 1 << (8 + i)
      }
      if (!arriving && (signal & ~lastPadInput)) showPadHints(true)
      lastPadInput = signal
      const jobs = !!pad.buttons[12]?.pressed
      if (jobs && !jobsHeld) {
        if (school) openLog()
        else if (session) openBook('Job board')
      }
      jobsHeld = jobs
      const light = !!pad.buttons[13]?.pressed
      if (light && !lightHeld) switchLamp()
      lightHeld = light
      const left = !!pad.buttons[14]?.pressed
      if (left && !leftHeld && f.lineLens) keys.add('closeLens')
      if (left && !leftHeld && session && f.pilot.mode === 'walking') keys.add('dogPress')
      leftHeld = left
      const right = !!pad.buttons[15]?.pressed
      if (right && !rightHeld) switchJob()
      rightHeld = right
      const bumper = !!pad.buttons[hoverButton.index]?.pressed
      if (bumper && !hoverHeld) requestHover()
      hoverHeld = bumper
      const reset = !!pad.buttons[10]?.pressed
      if (reset && !resetHeld && f.pilot.mode === 'seated') look.reset()
      resetHeld = reset
      const viewButton = !!pad.buttons[11]?.pressed
      if (viewButton && !viewHeld) {
        if (f.pilot.mode === 'walking') keys.add('zoomPress')
        else toggleOverhead()
      }
      viewHeld = viewButton
      const door = !!pad.buttons[3]?.pressed
      const action = !!pad.buttons[actionButton.index]?.pressed
      // In either vehicle X already opens the map. Only defer it while a
      // reply is on screen. Holding X or using X + Y always gets the map.
      if (action && !actionHeld) {
        const onFoot = f.pilot.mode === 'walking'
        if (lastLine?.reply && !keys.has('KeyC')) {
          replyTap = { until: lastLine.until, start: f.time, onFoot }
          if (onFoot) replyPress = replyTap.until
        } else if (onFoot) keys.add('actionPress')
      }
      if (replyTap && !replyTap.onFoot && (door || f.time - replyTap.start >= .25)) replyTap = undefined
      if (!action && replyTap) {
        if (!replyTap.onFoot && f.pilot.mode !== 'walking') replyPress = replyTap.until
        replyTap = undefined
      }
      actionHeld = action
      if (door && !vehicleHeld) {
        if (chartHeld(pad)) cyclePad()
        else vehicle = true
      }
      vehicleHeld = door
      const trigger = !!pad.buttons[7]?.pressed
      if (trigger && !triggerHeld && session && f.pilot.mode === 'walking') {
        if (rescueAction(f) === 'Whistle') whistle = true
        else keys.add('carryPress')
      }
      triggerHeld = trigger
      // Only a press that began on foot can extend a jump. Keep short taps
      // across polls between physics steps, even beside an interaction.
      const jump = !!pad.buttons[jumpButton.index]?.pressed
      if (!jump || f.pilot.mode !== 'walking') faceJump = false
      if (jump && !jumpHeld) {
        if (f.pilot.mode === 'seated' && (f.cargo?.line || crewReady(f))) keys.add('releaseCargo')
        else if (f.pilot.mode === 'seated' && f.day &&
          (f.day.shift?.orders.active || searching(f.day.jobs[f.day.selected]) || earlySurvey(f) || surveying(f))) keys.add('cameraPress')
        if (f.pilot.mode === 'walking') {
          faceJump = true
          keys.add('jumpPress')
        }
      }
      jumpHeld = jump
      return pad
    }
    let redraw = false
    let scenery: Scenery | undefined
    function graphics() {
      try {
        const gl = flightContext = canvas.getContext('webgl2', { antialias: true, alpha: false, stencil: true })
        if (!gl || gl.isContextLost()) throw Error('WebGL 2 is needed to fly.')
        renderer = createRenderer(gl, region, working ? 'cycle' : fullMoon, options.current.graphics === 'Quality', scenery)
        hud.dataset.scenery = scenery ? 'installed' : 'generated'
        // WebGL has copied the installed mesh. Ray tests keep their own
        // compact positions, so release the large staging buffer right away.
        const uploaded = scenery?.data.buffer
        if (uploaded && 'transfer' in uploaded && typeof uploaded.transfer === 'function') uploaded.transfer(0)
        scenery = undefined
        if (session?.flight.day.shift?.final && !session.onLastDrive && mode === 'Flying') {
          screen('Book')
          setBook({ desk: 'Turn in', flight: session.flight, warning: session.warning, rehearsal: !!practice })
        }
        if (session && session.resumed && !f.grounded && mode === 'Flying') screen('Paused')
        if (mode === 'Graphics unavailable') {
          // Sleep commits the new day before the fade. Adopt that same
          // flight for rendering and input even if the timer never fired.
          redraw = true
          screen(f.stopped ? 'Stopped' : 'Paused')
          if (session && session.flight !== f) fly(true, true)
        }
      } catch (error) {
        setReason(String(error))
        screen('Graphics unavailable')
      }
    }
    function lost(e: Event) {
      e.preventDefault()
      window.clearTimeout(sleepTimer)
      renderer = undefined
      setReason('Waiting for WebGL 2 to reconnect.')
      screen('Graphics unavailable')
    }
    let failed = false
    let checkpointTimer: number | undefined
    // File saves wait for an acknowledged disk sync. Give the compositor
    // the frame first. Coalesce catch-up ticks and never defer a pause,
    // an event save or the final checkpoint on leaving the game.
    const afterFrame = platform.standalone && !practice ? (checkpoint: () => void) => {
      if (checkpointTimer !== undefined) return
      checkpointTimer = window.setTimeout(() => {
        checkpointTimer = undefined
        if (failed) return
        try { checkpoint() } catch (error) { failFrame(error) }
      }, 0)
    } : undefined
    const save = () => {
      stopFeedback()
      if (!failed) session?.save()
    }
    const hidden = () => {
      if (document.hidden) pause()
    }
    function failFrame(error: unknown) {
      failed = true
      cancelAnimationFrame(frame)
      console.error('Chopper Valley frame failed', error)
      const detail = error instanceof Error ? error.message : String(error)
      const saved = practice ? undefined : session
      onFailure({
        message: detail || 'The game could not finish this frame.',
        working: !!saved,
        safeStop: saved?.safeStop,
      }, saved?.point, saved?.recovery)
    }
    let suspended = false
    const unsubscribe = platform.onResume?.(() => {
      if (!suspended || failed) return
      suspended = false
      frame = requestAnimationFrame(tick)
    })
    function tick(now: number) {
      try {
        if (platform.interrupted?.()) {
          if (mode === 'Flying') pause()
          suspended = true
          return
        }
        drawFrame(now)
        frame = requestAnimationFrame(tick)
      } catch (error) { failFrame(error) }
    }
    // Keep diagnostics live for controller replays without repeatedly
    // formatting parked vehicles or mutating dozens of identical attributes.
    const readings: Record<string, number | string> = Object.create(null)
    function reading(key: string, value: number | string, places?: number) {
      if (readings[key] === value) return
      readings[key] = value
      hud.dataset[key] = typeof value === 'number' && places !== undefined ? value.toFixed(places) : String(value)
    }
    function drawFrame(now: number) {
      if (!renderer) return
      if (session) syncSaving()
      const pad = controller()
      const refuel = f.pilot.mode === 'seated' && (keys.has('KeyF') || !!pad?.buttons[1]?.pressed)
      const { wide, wind: ambient, passengers, sound: enabled } = options.current
      const wind = session ? routeWind(session.flight, ambient) : ambient
      const w = window.innerWidth,
        h = window.innerHeight
      if (!w || !h) return
      if (profile !== options.current.graphics) {
        // A deliberate change deserves a fresh performance sample. Do not
        // carry a previous profile's latched fallback through the menu.
        profile = options.current.graphics
        resolution.reset()
        redraw = true
      }
      const handheld = profile === 'Handheld'
      const reduced = handheld || resolution.reduced
      reading('graphics', profile)
      reading('reduced', String(reduced))
      renderer.highShadows(profile === 'Quality')
      const resized = resize(
        w,
        h,
        window.devicePixelRatio || 1,
        reduced,
        options.current.pixelSize,
      )
      if (resized) {
        resolution.suspend()
        setAutoPixelSize(resized.autoSize)
        // Reserve at least the height of the pickup speedometer even on a short screen.
        const height = Math.max(60, 90 * instrumentScale(w, h))
        hud.parentElement!.style.setProperty('--hud-scale', String(hudScale(w, h)))
        hud.parentElement!.style.setProperty('--instrument-height', height + 'px')
      }
      if (mode === 'Flying') {
        if (steep !== options.current.steep) {
          steep = options.current.steep
          look.reset()
        }
        cadence.advance(now, handheld, !!resized)
        reading('targetHz', cadence.targetHz)
        if (!cadence.draw && !cadence.steps) return
        if (f.time === 0 && active) f.lever = 0
        // Count presented frames, excluding the extra controller polls at 120 Hz.
        if (cadence.draw && !document.hidden && !handheld && !resized) resolution.observe(now)
        for (let i = 0; i < cadence.steps; i++) {
          const input = sample(keys, f.lever, armed ? pad : undefined, f.pilot.mode === 'seated')
          waiting = pad && !input.waitForRelease && input.collectiveTarget === undefined &&
            pad.buttons[7]?.value > 0.05 && !input.lever ? 'Squeeze RT to match collective' : ''
          const power = keys.delete('powerPress') || keys.has('KeyI') || (armed && !!pad?.buttons[powerButton.index]?.pressed)
          const inTruck = f.pilot.mode === 'driving'
          const outside = f.pilot.mode !== 'seated'
          const milling = !!millFor(f)?.operating
          const looking = (!!input.look || keys.has('KeyB')) && f.pilot.mode === 'walking' &&
            f.pilot.travel.mode === 'ground' && !milling && !f.kit.transfer && !f.hose.transfer
          const inspecting = looking || !!orbit.eye
          const walk = outside ? onFoot(keys, milling ? 0 : inspecting ? orbit.rotation : orbit, pad, f.pilot.travel.mode) : undefined
          if (milling && walk) {
            // Use full key travel and a linear stick, independent of
            // walking pace, camera bearing and the run modifier.
            walk.x = walk.across
            walk.y = -walk.climb
          }
          // Keep chart controls separate from actions in the world.
          const readingChart = f.pilot.mode === 'walking' && chartHeld(pad)
          const reply = replyPress !== undefined && replyPress === lastLine?.until && lastLine.reply &&
            replyPress === exchange(f)?.until && !chartHeld(pad) && !inspecting
          replyPress = undefined
          const zoomPress = keys.delete('zoomPress') && looking && !readingChart
          let action = keys.delete('actionPress') && !readingChart && !inspecting
          let releaseCargo = keys.delete('releaseCargo')
          const carry = keys.delete('carryPress') && !readingChart && !inspecting
          const callPepper = keys.delete('dogPress') && !readingChart && !inspecting
          if (readingChart || inspecting) interact = false
          if (inspecting) {
            vehicle = whistle = false
            if (readingChart && walk) walk.orbit = walk.tilt = 0
          }
          if (!audio && pad && (power || vehicle || interact || action || callPepper || whistle || walk?.x || walk?.y || input.lever || input.collectiveTarget)) sound()
          if (walk && inTruck) Object.assign(walk, { across: truckSteer(keys, pad), throttle: truckThrottle(keys, pad) })
          if (walk && keys.delete('dropPress')) walk.drop = true
          if (walk && (keys.delete('jumpPress') || (pad && faceJump))) walk.jump = true
          const wasHovering = f.autoHover
          const running = f.engine.stage === 'running'
          if (inspecting) {
            faceJump = false
            keys.delete('Space')
          }
          const holding = !readingChart && !inspecting && (keys.has('KeyX') || (milling && keys.has('KeyE')) || !!(pad && armed && actionHeld && !replyTap))
          const early = session && !milling ? interruption(f) : undefined
          const usePad = !!pad && armed
          const pressed = early === 'use' ? interact || action : early === 'door' ? interact || vehicle : releaseCargo
          const heldDown = early === 'use' ? holding || keys.has('heldKeyE') : early === 'door'
            ? keys.has('heldKeyE') || (usePad && vehicleHeld) : keys.has('heldKeyQ') || (usePad && jumpHeld)
          // A tap on its own explains what to do instead.
          if (early === 'door' && f.grounded && pressed) exitHintUntil = f.time + 2
          const confirmed = confirm.step(early, pressed, heldDown, dt)
          if (early === 'use') {
            interact = false
            action = confirmed
          } else if (early === 'door') {
            interact = false
            vehicle = confirmed
          } else if (early) releaseCargo = confirmed
          const pick = Number(keys.delete('pickRight')) - Number(keys.delete('pickLeft'))
          if (pick && f.lineLens) input.right = pick
          if (f.lineLens?.field) {
            input.right = Number(keys.has('aimArrowRight')) - Number(keys.has('aimArrowLeft')) || input.right
            input.forward = Number(keys.has('aimArrowUp')) - Number(keys.has('aimArrowDown')) || input.forward
          }
          const controls = { ...input, camera: keys.delete('cameraPress'), closeLens: keys.delete('closeLens'),
            chart: chartHeld(pad), releaseCargo, reply,
            walk, interact, action, actionHeld: holding, callPepper, carry, whistle, vehicle, toggleHover,
            toggleLight: keys.delete('lightPress'), inspecting, power }
          if (session) {
            if ((interact || action) && !milling && millDesk(f) === 'orders') {
              openBook('Job board', true)
              break
            }
            // The same exchange may run through several turns beside the
            // bed or desk. Keep Y available there without spending an X reply.
            const deskPress = interact || (padHints && lastLine ? vehicle && !readingChart : action)
            const desk = deskPress && !wakingAtNight(session.flight.day, f.time) && atDesk(f, waking)
            if (desk) {
              openBook(desk === 'bed' ? 'Turn in' : 'Job board')
              break
            }
            const before = session.flight.day.transmission
            const alarm = session.flight.day.shift?.alarm
            const seconds = alarm && f.time - alarm.time
            if (enabled && seconds !== undefined && seconds < .56 && seconds + dt >= .56) {
              sound()
              audio?.radio()
            }
            session.tick(controls, ambient, afterFrame)
            syncSaving()
            if (session.flight !== f) {
              fly(true)
              break
            }
            if (session.problem?.kind === 'conflict') break
            signalDispatch(before)
            if (readyToWake(f)) {
              session.restart()
              fly(true)
              break
            }
          } else if (school) {
            school.tick(controls, wind)
            if (readyToWake(f)) {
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
            if (!outside) {
              orbit = look.leave(options.current.follow ? rotation : fixedRotation, steep)
              // A power press begun in the cockpit cannot start a sprint on exit.
              if (pad?.buttons[powerButton.index]?.pressed) carried.add(powerButton.index)
            }
            setOnFootMode(!outside)
            sample = createInput()
            if (outside) {
              // A held sprint button, trigger or movement key must not operate the helicopter.
              keys.clear()
              armed = false
              sittingDown = true
            }
          }
          if (walk && !milling) orbitPilot(orbit, f, zoomPress ? { ...walk, zoomPress } : walk,
            options.current.follow && (!f.conversation || !!f.day?.shift?.firstWeek?.turn?.near), dt, looking, options.current.steep, wide)
          if (f.pilot.mode !== 'seated') {
            overhead = false
            if (look.view.tilt || look.view.close) look.step(undefined, dt, { leaving: true })
          } else if (outside) {
            look.board(orbit, options.current.follow ? rotation : fixedRotation, options.current.steep)
          } else look.step(input.look, dt, {
            stickTilt: overhead ? 0 : input.cameraTilt,
            flight: options.current.follow ? f : undefined,
            parked: f.engine.stage === 'off' && !overhead,
            steep,
          })
          overheadBlend = easeOverhead(overhead && !input.look, dt)
          craneBlend = Math.max(0, Math.min(1, craneBlend + (millFor(f)?.operating ? 2.3 : -2.8) * dt))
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
        if (cadence.steps || !f.time) {
          if (mode === 'Flying') rumble.update(f, pad && currentPad, options.current.rumble)
          audio?.update(f, enabled && !f.stopped)
        }
        if (!cadence.draw && mode === 'Flying' && !redraw) return
      } else if (!resized && !redraw) return
      redraw = false
      const orders = f.day?.shift?.orders
      const chart = mode === 'Flying' && chartHeld(pad)
      const incident = accident(f)
      const camera = orders?.camera.open && !chart && !incident && f.pilot.mode === 'seated' ? orders : undefined
      const lens = !chart && !incident && f.autoHover && f.lineLens
      const crane = millFor(f)
      const mill = crane?.operating && !chart ? crane : undefined
      const watch = !chart && !incident && f.day?.shift?.skywatch
      const table = !chart && !incident && kitchenView(f, w, h)
      const hose = !chart && !incident && !camera && !lens && hoseView(f, w, h)
      const normal = table || hose || (f.homecoming !== undefined ? tailgateView(f, w, h, f.homecoming) : watch ? starlitView(f, w, h, watch) :
        lens ? (lens.field ? fieldView(w, h, lens.field) : spanView(w, h, lens.span)) : camera ? aerialView(f, w, h, camera.camera) : framing(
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
        orbit.conversation && !orbit.framed && options.current.follow && !wide,
      ))
      const view = craneBlend && !chart && !camera && inMill(f) ? millView(w, h, normal, craneBlend) : normal
      const blocked = hoverBlocker(f)
      const hoverHint = blocked && f.hoverHintUntil > f.time ? 'Auto-hover · ' + blocked : ''
      const stage = f.engine.stage
      const fuelMessage = f.pilot.mode === 'seated' && !incident ? fuelHint(f, padHints, refuel) : ''
      const engineHint = f.pilot.mode === 'seated' && !incident &&
        !(school && stage === 'running' && school.id !== 'free') &&
        !(showIntro && (stage === 'off' || stage === 'running')) &&
        (!f.touchdown || f.time - f.touchdown > 2.5 || (stage !== 'running' && stage !== 'stopping'))
          ? stage === 'running' && session && !leavingHere(session.flight) ? '' : powerHint(f, padHints, !!session && lastLanding(session.flight))
          : ''
      const desk = session && atDesk(f, waking)
      const spoken = exchange(f)
      // Reading the job board doesn't make it bedtime. Step outside first.
      if (waking && (!atHome(f) || offDuty(f.day!))) waking = false
      const deskButton = !padHints ? 'E' : spoken ? 'Y / △' : actionButton.label
      const deskHint = desk && !(desk === 'bed' && waking) ?
        deskButton + (desk === 'bed' ? '  Go to bed' : '  Job board') : ''
      const duty = f.day?.jobs[f.day.selected]
      const aim = f.pilot.mode === 'seated' ? chimneyTarget(f) : undefined
      const landing = !aim ? '' : aim.gap ? ' · ' + aim.gap + ' m above the ' + aim.site : ' to the ' + aim.site
      const patientAboard = f.riders.some(r => r.assisted && !r.truck && r.mode === 'riding')
      // The trigger can still be held from the approach. Only a fresh
      // squeeze is an attempt to climb out of the hover.
      const trigger = pad?.buttons[7]?.value ?? 0
      restingTrigger = f.autoHover ? Math.min(restingTrigger ?? trigger, trigger) : undefined
      const tryingToFly = keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') ||
        keys.has('ArrowRight') || keys.has('KeyA') || keys.has('KeyD') || keys.has('KeyW') || keys.has('KeyS') ||
        (pad && (Math.hypot(pad.axes[0], pad.axes[1]) > .22 || trigger - (restingTrigger ?? trigger) > .15 ||
          (!pad.buttons[6]?.pressed && Math.abs(pad.axes[2] ?? 0) > .22)))
      if (!f.autoHover) releaseHintUntil = 0
      else if (tryingToFly && !lens && !camera) releaseHintUntil = f.time + 1.5
      const releaseHover = !!hose || f.time < releaseHintUntil || patientAboard || ((duty?.terms?.line || duty?.rescue?.call === 'mine') && !aim &&
        !duty.offer && !duty.paid && !duty.closed)
      const rim = rimWarning(f)
      if (rim) {
        rimMessage = rim
        rimHintUntil = f.time + 1
      }
      const rimHint = options.current.help && f.time < rimHintUntil && !f.grounded && !f.crash && f.pilot.mode === 'seated'
        ? rimMessage : ''
      const exitHint = f.time < exitHintUntil && f.grounded && f.pilot.mode === 'seated'
        ? 'Hold ' + (padHints ? 'Y / △' : 'E') + ' to exit' : ''
      const hint =
        mode !== 'Flying'
          ? ''
          : exitHint ? exitHint
          : fuelMessage || hoverHint || f.pilot.feedback || rimHint || deskHint
            ? fuelMessage || hoverHint || f.pilot.feedback || rimHint || deskHint
            : engineHint || (f.autoHover && f.pilot.mode === 'seated' && !refuel && !f.cargo?.line
                ? !f.hoverAnchor ? 'Auto-hover · Settling'
                  : f.cargo?.crewLine ? 'Hold steady · Eddie is rigging the load'
                  : crewReady(f)?.wait ? (padHints ? 'A / ×' : 'Q') + '  Ask Eddie to rig    ' + (padHints ? 'Y / △' : 'E') + '  Rappel'
                  : releaseHover ? (padHints ? 'LB / L1' : 'H') + '  Release auto-hover'
                  : !rig(f) ? (padHints ? 'LB / L1' : 'H') + '  Release auto-hover'
                  : (interruption(f) ? 'Hold ' : '') + (padHints ? 'Y / △' : 'E') + '  Rappel · ' + lineLength + ' m line' + landing
                : waiting)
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
      const shiftTarget = session && followJob && !refuel ? shiftMark(session.flight) : undefined
      const bearing = orders?.active || shiftTarget?.favour || shiftTarget?.vehicles === 'helicopter' ||
        (shiftTarget?.label === 'Home' && movedIn(f.day)) ? shiftTarget : undefined
      const line = session && followJob && !refuel && f.day ? lineSite(f, f.day.jobs[f.day.selected]) : undefined
      const kerb = session && followJob && !refuel ? drivingMark(session.flight) : undefined
      const routes = session && !incident && !mill && !camera && !lens && f.time >= wakeTime ? trackedJobs(session.flight, padHints) : undefined
      const focused = routes?.find(r => r.focused)
      const landmark = session && followJob && !refuel && !via && !bearing && !line && !routes &&
        !chart && !lens && !camera && !mill && !incident && !f.stopped ? landmarkHint(session.flight, padHints) : undefined
      const unmarked = !!session && followJob && !refuel && !chart && unmarkedFlight(session.flight)
      const ceremonyGoal = weddingGoal(f)
      const goal: Goal | undefined = chart || lens || mill || hose || view.firstPerson || refuel || f.conversation || incident || f.stopped || focused?.held || unmarked ? undefined :
        ceremonyGoal ? ceremonyGoal :
        session && followJob ? boardGoal(session.flight) ?? jobGoal(session.flight, landingSites[target], via) :
        school && f.pilot.mode === 'walking' && (mark || f.rooms?.name === 'Ready room' || f.dreaming)
          ? exitGoal(f, mark?.onFoot ? mark.site : f) ?? (mark?.onFoot ? mark : { site: f, radius: 0, vehicles: 'helicopter' })
          : mark?.onFoot || f.pilot.mode === 'seated' ? mark : freeFlightGuest(f)
      if (goal && !ceremonyGoal && session && followJob) goal.slot = focused?.slot ?? session.flight.day.slot
      // Expose Sylvie’s window once, then draw the pilot's normal view
      // before presenting this frame. No change of controls or HUD.
      const birthday = f.day?.shift?.birthday
      if (birthday && !birthday.image && lastWindowPrint !== birthday && !flightRendering?.paused && !incident) {
        lastWindowPrint = birthday
        const frame = photoView(f, w, h, birthday)
        renderer.draw(f, frame, wind, reduced)
        printPhoto(canvas, frame, birthday)
        if (birthday.image) {
          if (enabled) audio?.shutter()
          session?.save()
        }
      }
      const portrait = f.day?.shift?.ceremony?.photo
      if (portrait && !portrait.image && !flightRendering?.paused && !incident) {
        const frame = photoView(f, w, h, weddingCamera)
        frame.photographer = portrait.withJason ? 'val' : 'jason'
        frame.includePilot = portrait.withJason
        renderer.draw(f, frame, wind, reduced)
        printPhoto(canvas, frame, portrait)
        if (portrait.image) {
          if (enabled) audio?.shutter()
          session?.save()
        }
      }
      if (flightRendering?.paused) {
        flightRendering.pending = () => renderer?.draw(f, view, wind, reduced, goal)
      } else renderer.draw(f, view, wind, reduced, goal)
      let prompt: HudMessage | undefined
      const scale = hudScale(w, h)
      const overlay = hudView(view, scale)
      const bounds = (element: Element | null) => {
        const rect = element?.getBoundingClientRect()
        if (!rect || scale === 1) return rect
        return new DOMRect(rect.x / scale, rect.y / scale, rect.width / scale, rect.height / scale)
      }
      c.save()
      c.scale(scale, scale)
      if (watch || table || hose || f.homecoming !== undefined) {
        c.clearRect(0, 0, overlay.w, overlay.h)
      } else if (mill) {
        if (craneBlend === 1) millInstruments(c, overlay, f, mill, padHints)
        else c.clearRect(0, 0, overlay.w, overlay.h)
      } else if (lens) {
        if (lens.field) fieldScope(c, overlay, f, lens, padHints)
        else spanScope(c, overlay, f, lens, padHints)
      } else if (camera) {
        const latest = latestPrint(camera)
        if (!flightRendering?.paused && camera.camera.shutter !== undefined && latest && !latest.image) {
          if (enabled) audio?.shutter()
          printPhoto(canvas, view, latest)
          // A reload can separate the saved retake from the contact sheet.
          const copy = camera.prints.find(shot => shot.at === latest.at && shot.id === latest.id)
          if (copy) copy.image = latest.image
          session?.save()
        }
        viewfinder(c, overlay, f, camera, padHints)
      } else prompt = instruments(c, f, overlay, passengers, hint, unmarked ? -1 : target, chart, pickup, view.binoculars ? !keys.has('KeyB') : padHints, region, !!pixelTimer, mark, unmarked ? undefined : via,
        chart || routes ? { top: header.current!.getBoundingClientRect().bottom / scale,
          tip: bounds(tip.current), panel: bounds(missionPanel.current) } :
          session && !unmarked && !f.grounded && view.w > 540 && (view.w < 985 || view.h < 510)
            ? { top: header.current!.getBoundingClientRect().bottom / scale } : undefined,
        refuel && !f.grounded ? fuelStop(f) : bearing ? { ...bearing, name: bearing.label } : kerb ?? line, unmarked ? undefined : routes, followJob && !refuel)
      if (line && !chart && !lens && !camera && !mill) lineGauge(c, overlay, f, padHints)
      if (!chart && !view.firstPerson && !mill && !incident && !f.stopped && session) {
        readPostcard(c, f, overlay)
        readKitchenNote(c, f, overlay)
      }
      c.restore()
      if (school) {
        const guide = chart ? undefined : school.guidance(padHints)
        if (guide?.heading !== lastCoach?.heading || guide?.prompt !== lastCoach?.prompt || guide?.progress !== lastCoach?.progress)
          setCoach(lastCoach = guide)
        reading('lesson', school.id)
        reading('leg', school.leg)
        reading('passed', school.book.completed.length)
        reading('aircraft', f.aircraft.name)
        reading('x', f.x, 2)
        reading('y', f.y, 2)
        reading('z', f.z, 2)
      }
      const storyLine = !chart && !incident && !view.binoculars && !prompt?.tone ? spoken : undefined
      // A specific task (opening a door, treating a patient, etc.) keeps its shortcut.
      if (storyLine?.reply && f.pilot.mode === 'walking' &&
        (prompt?.text.includes(actionButton.label) || /\bX {2}/.test(prompt?.text ?? ''))) storyLine.reply = false
      const next = prompt
      if (import.meta.env.DEV) {
        hud.dataset.greeting = f.conversation?.id ?? ''
        hud.dataset.mood = f.conversation?.mood ?? ''
      }
      // Most frames repeat the same prompt. Only update React when its content changes.
      if (
        next?.text !== displayed?.text ||
        next?.tone !== displayed?.tone ||
        next?.detail !== displayed?.detail ||
        next?.softLanding !== displayed?.softLanding
      ) {
        displayed = next
        setMessage(next)
      }
      if (tip.current && holdShown !== confirm.progress) {
        holdShown = confirm.progress
        tip.current.style.setProperty('--hold', String(Math.min(1, holdShown)))
      }
      reading('crane', crane?.operating ? crane.stage : '')
      if (f.rooms) {
        reading('room', f.rooms.name)
        reading('storey', f.rooms.level)
      }
      if (session) {
        const { day } = session.flight
        reading('winch', f.carry?.winch?.phase ?? '')
        reading('carry', f.carry?.move?.kind ?? (f.carry ? 'carrying' : 'none'))
        const phase = visitingFriends(session.flight) === 'dinner' ? 'Thursday at the Harts’' : phaseOfDay(day, f.time)
        const showJobs = !incident && !mill && !camera && !lens && !watch && !table && !hose && f.homecoming === undefined && f.time >= wakeTime
        const rows = showJobs && (!unmarked || routes) ? missionRows(session.flight, routes, padHints) : []
        const updates = showJobs && day.updates ? day.updates.filter(n => n.until > f.time) : []
        const notice = currentNotice(day, f.time)
        const call = day.jobs.find(job => job.offer === 'radio' && job.id === day.transmission)
          ?? day.jobs.find(job => job.offer === 'radio')
        const alarm = day.shift?.alarm
        const incoming = call && !incident && !chart ? (call.overnight && alarm ? alarm.clock + ' · ' : '') + incomingMessage(call) : ''
        const account = (practice?'Practice · ':'')+(day.arrival ? 'First evening' : 'Day ' + day.morning.number + ' · ' + phase)
          + (wind >= 0.5 ? ' · W ' + Math.round(wind) + ' m/s' : '')
        const wedding = weddingHint(f)
        const task = (session.age < 7 && !session.problem && session.warning) || (visiting && !incident && visitCaption(session.flight,visiting.id)) || (incident ? '' :
          day.dream && !day.arrival && f.time < 5 ? 'Just a bad dream. It’s morning again.' :
          camera || lens || watch || table || hose || f.homecoming !== undefined || orders?.mill?.operating ? '' :
          notice && day.record.roadSince !== undefined ? day.record.advisory + '\n' + notice :
          wedding ? wedding :
          notice ? notice :
          day.record.advisory ? day.record.advisory :
          f.time < wakeTime || (atHome(f) && offDuty(day) && f.engine.stage === 'off') ? '' :
          f.engine.refuelling ? 'Refuelling · ' + Math.floor(f.engine.fuel) + ' L' :
          f.autoHover && earlySurvey(f) ? surveyHint(f, padHints) :
          rows.length ? '' :
          shiftHint(session.flight, padHints) ??
          landmark ??
          (offDuty(day) ? movedIn(day) ? 'Off duty · Sleep at Turnoff Cabin' : 'Off duty · Sleep at Kit’s Cabin southwest of Dispatch' :
          day.finished != null ? movedIn(day) ? 'Last job done · Head home to Turnoff Cabin' : 'Last job done · Head home to Riverside' :
          day.selected < 0 ? call || typeof day.hydroDeparture === 'number' ? '' : day.checkedIn !== undefined && day.jobs.every(j => j.paid || j.offer === 'standby')
            ? standbyMessage : 'Check the job board · ' + (padHints ? 'D-pad ↑' : 'J') :
          jobHint(session.flight, day.jobs[day.selected], padHints)))
        // Whoever is talking gets a voice, and time to finish the sentence.
        const scope = lens ? lens.field ? fieldPrompt(f, lens) : spanPrompt(f, lens) : ''
        const heard = talk(f, [
          { slot: 'task', text: task === spoken?.text ? '' : task || '', row: task !== notice && task !== wedding, until: task === wedding ? undefined : day.until },
          { slot: 'dialogue', text: storyLine?.text ?? '', until: storyLine?.until },
          ...updates.map(n => ({ slot: 'update' + n.slot, text: n.message, until: n.until })),
          { slot: 'scope', text: scope, row: true },
          { slot: 'call', text: incoming, call: true },
          ...rows.map(r => ({ slot: 'job' + r.slot, text: r.held ? '' : r.hint, row: true })),
        ])
        const caption = heard.shown[0]
        rows.forEach((r, i) => { if (!r.held) r.hint = heard.shown[heard.shown.length - rows.length + i] })
        if (heard.cut) audio?.hush()
        if (heard.next && enabled) audio?.say(heard.next, f)
        if (import.meta.env.DEV && heard.next) hud.dataset.speech = heard.next.id + (heard.next.radio ? ' · radio · ' : ' · ') + heard.next.words
        const lesson = options.current.help && mode === 'Flying' && !practice && !chart && !mill && !view.firstPerson && !session.problem &&
          !incoming && !notice && !day.record.advisory && !next?.tone && !pixelTimer
          ? firstStepHint(session.flight, padHints) : undefined
        if (lesson?.action !== lastStep?.action || lesson?.keys !== lastStep?.keys) setFirstStep(lastStep = lesson)
        if (account !== lastAccount) {
          setAccount(lastAccount = account)
          setFirstEvening(!!day.arrival)
        }
        if (caption !== lastTask) setTask(lastTask = caption)
        if (storyLine?.until !== lastLine?.until || storyLine?.text !== lastLine?.text || storyLine?.reply !== lastLine?.reply)
          setDialogueLine(lastLine = storyLine)
        if (!sameRows(lastRows, rows)) setRows(lastRows = rows)
        if (updates.length !== lastUpdates.length || updates.some((n, i) => n !== lastUpdates[i])) setUpdates(lastUpdates = updates)
        if (incoming !== lastRadio) setRadio(lastRadio = incoming)
        reading('day', day.morning.number)
        reading('phase', phase)
        reading('cash', balance(day))
        reading('jobs', day.jobs.filter(j => j.paid).length)
        if (day.shift) {
          reading('summer', day.shift.off ? 'off' : day.shift.service?.stage ?? 'work')
          reading('order', day.shift.orders.active ?? '')
          reading('prints', day.shift.orders.prints.length)
          reading('lens', lens ? lens.field ?? 'span' : camera ? 'open' : '')
          reading('racks', day.shift.orders.racks)
        }
      }
      if (curtain.current && mode !== 'Sleeping') {
        const alarm = f.day?.shift?.alarm
        const elapsed = alarm && f.time - alarm.time
        const label = alarm && elapsed !== undefined && elapsed >= .56 && elapsed < 3.8 ? alarm.clock : ''
        if (curtain.current.dataset.alarm !== label) {
          curtain.current.dataset.alarm = label
          setPageTime(label)
        }
        const close = incident ? (f.time - incident.start - 1.24) / .76 :
          elapsed !== undefined ? 1 - (elapsed - 1.38) / 1.58 : f.day?.arrival ? 1 - (f.time - .5) / 1.5 : session || f.dreaming ? 1 - f.time / .69 : 0
        curtain.current.style.opacity = String(Math.min(1, Math.max(0,close)))
      }
      reading('kit', f.kit.transfer?.action ?? f.kit.place)
      hud.toggleAttribute('data-homecoming', f.homecoming !== undefined)
      hud.toggleAttribute('data-sanding', !!table)
      hud.toggleAttribute('data-mill-watch', !!hose)
      reading('hose', f.hose.transfer?.action ?? f.hose.place)
      if (!region) {
        reading('truckSpeed', f.truck.speed, 2)
        reading('truckX', f.truck.x, 2)
        reading('truckY', f.truck.y, 2)
      }
      const status = f.grounded || incident ? 'ground' : f.autoHover ? 'on' : blocked ? 'blocked' : 'off'
      if (hud.dataset.hover !== status) {
        hud.dataset.hover = status
        setHover(status)
      }
      const driving = f.pilot.mode === 'driving'
      const lightOn = driving ? f.truck.headlights : f.searchlight
      const light = (isNight(f) || lightOn) && (f.pilot.mode === 'seated' || driving) && !incident ?
        (lightOn ? 'on' : 'off') : 'hidden'
      if (hud.dataset.light !== light) {
        hud.dataset.light = light
        setLamp(light)
      }
      if (hud.dataset.engine !== stage) {
        hud.dataset.engine = stage
        setEngineOff(stage === 'off')
      }
      reading('rpm', f.rpm, 3)
      reading('fuel', f.engine.fuel, 3)
      reading('cutoff', f.engine.cutoffTime, 2)
      reading('pilot', f.pilot.mode)
      const motion = f.pilot.travel.mode
      const descent = motion === 'rappel' ? 'On line' : ''
      if (hud.dataset.descent !== descent) {
        hud.dataset.descent = descent
        setDescent(descent)
      }
      reading('motion', f.workout?.kind ?? motion)
      reading('pilotZ', f.pilot.z, 2)
      reading('pilotX', f.pilot.x, 2)
      reading('pilotY', f.pilot.y, 2)
      const hintState = next ? 'active' : ''
      if (hud.dataset.hint !== hintState) hud.dataset.hint = hintState
      reading('flight', f.stopped ? 'stopped' : incident ? 'crashing' : f.grounded ? 'landed' : 'flying')
      const chartMode = chart ? f.mine.inside ? 'mine' : 'valley' : 'local'
      if (hud.dataset.chart !== chartMode) hud.dataset.chart = chartMode
      reading('pad', mark?.site.name ?? line?.name ?? landingSites[target]?.name ?? '')
      reading('clearance', view.clearance, 2)
      reading('collective', f.lever, 3)
      reading('heading', f.yaw, 3)
      reading('camera', view.transition > 0 && view.transition < 1 ? 'transition' : view.firstPerson ? 'first-person' : 'external')
      const magnification = !chart && view.binoculars ? String(view.binoculars.power) : ''
      if (hud.dataset.binoculars !== magnification) hud.dataset.binoculars = magnification
      reading('rotation', view.rotation, 3)
      reading('elevation', Math.atan2(view.sin, view.cos), 3)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', pause)
    window.addEventListener('pagehide', save)
    if (session && !practice) window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', hidden)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', graphics)
    function startRenderer(now: number) {
      if (session) {
        setOnFootMode(f.pilot.mode !== 'seated')
        setDriving(f.pilot.mode === 'driving')
      }
      recovery.current = undefined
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
    }
    // The single-game package includes a compiled Blackwood mesh. Keep
    // the procedural path for training, context recovery and old packages.
    const load = import.meta.env.MODE === 'chopper-valley' && !region ? new AbortController() : undefined
    if (load) {
      void loadScenery(load.signal).catch(() => undefined).then(result => {
        if (load.signal.aborted) return
        scenery = result
        frame = requestAnimationFrame(startRenderer)
      })
    } else frame = requestAnimationFrame(startRenderer)
    return () => {
      load?.abort()
      unsubscribe?.()
      window.clearTimeout(checkpointTimer)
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
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', hidden)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', graphics)
      // Disposing GL objects leaves Chromium's drawing surface and driver
      // allocations alive until the context itself goes away. Release them
      // when leaving the map, never when React restarts this effect in place.
      if (!canvas.isConnected) {
        if (flightContext && !flightContext.isContextLost()) {
          flightContext.getExtension('WEBGL_lose_context')?.loseContext()
        }
        hud.width = hud.height = 0
      }
    }
  }, [region, landingSites, start, change, training, footStart, working, fullMoon, drill, onFailure, recovery, playback])
  const paused = menu === 'Paused',
    error = menu === 'Graphics unavailable'
  const conflict = saveProblem?.kind === 'conflict' ? saveProblem : undefined
  const scene = training ? 'school' : !region ? 'blackwood' : undefined
  const showSubtitles = onFootMode && !driving
  const subtitle = showSubtitles && !dialogueLine && dialogueCaption(task) ? task : ''
  const captions = showSubtitles ? updates.filter(n => dialogueCaption(n.message)) : []
  const notices = captions.length ? updates.filter(n => !captions.includes(n)) : updates
  const line = dialogueLine && <span className="valley-dialogue">{dialogueLine.text}</span>
  const reply = dialogueLine?.reply
  // In a vehicle the other speaker stays on the radio. Jason answers
  // where the player just tapped X. On foot both share the subtitles.
  const answer = !showSubtitles && dialogueLine?.pilot && line
  const radioLine = !showSubtitles && !dialogueLine?.pilot && line
  return (
    <main className="chopper-valley" data-working={working || undefined} data-training={training || undefined}
      data-paging={!!pageTime && menu === 'Flying' || undefined}>
      <canvas ref={world} className="chopper-valley-world" aria-hidden="true" />
      <canvas ref={overlay} tabIndex={0} aria-label={training ? 'Kestrel Field flight school' : working ? 'Blackwood Valley' : 'Chopper Valley free flight'} />
      <header ref={header}>
        <div className="valley-readout valley-status">
          {!working && <strong>{training ? 'KESTREL FIELD' : 'CHOPPER VALLEY'}</strong>}
          {working ? account : driving ? (
            'SUV'
          ) : descent ? (
            descent
          ) : onFootMode ? (
            'On foot'
          ) : (
            training ? 'Finch' : valleyName
          )}
          {import.meta.env.DEV && !working && settings.wind > 0 && ' · W 4 m/s'}
          {import.meta.env.DEV && settings.passengers > 0 && ' · Ballast'}
        </div>
        {menu === 'Flying' && (
          <span className="chopper-valley-flight-actions">
            {training && <button aria-keyshortcuts="J" onClick={() => schoolActions.current.open()}>
              Logbook
            </button>}
            {working && !firstEvening && <button aria-keyshortcuts="J" onClick={() => deskActions.current.open('Job board')}>
              {radio ? 'Radio' : 'Jobs'}
            </button>}
            {lamp !== 'hidden' && <button aria-keyshortcuts="L" aria-pressed={lamp === 'on'}
              title={driving ? 'Headlights' : 'Searchlight · Requires engine power'} onClick={() => {
                lampSwitch.current()
                overlay.current?.focus({ preventScroll: true })
              }}>
              {driving ? 'Lights' : 'Light'}{lamp === 'on' && ' ✓'}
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
                Auto-hover{hover === 'on' && ' ✓'}
              </button>
            )}
            <button aria-keyshortcuts="Escape P" onClick={() => actions.current.pause()}>
              <Pause size={13} fill="currentColor" /> Pause
            </button>
          </span>
        )}
        {menu === 'Flying' && settings.sound && (
          <EnableSound playback={playback} target={overlay} className="valley-enable-sound" />
        )}
        {training && menu === 'Flying' && coach && <output className="valley-readout school-coach">
          <strong>{coach.heading}</strong>{coach.prompt}
          {coach.progress > 0 && <i style={{ width: coach.progress + '%' }} />}
        </output>}
        {working && menu === 'Flying' && saveProblem && (
          <span className="valley-readout valley-save-warning" role="alert">
            {saveProblem.kind === 'storage' ? 'Autosave unavailable · Retrying' : saveProblem.message}
          </span>
        )}
        {working && menu === 'Flying' && ((task && !subtitle) || radioLine || radio || rows.length > 0 || notices.length > 0) && (
          <output ref={missionPanel} className="valley-readout valley-task" data-pair={rows.length || notices.length ? '' : undefined}>
            <MissionStrip rows={rows} updates={notices} pad={controllerActive} switchJob={() => {
              changeJob.current()
              overlay.current?.focus({ preventScroll: true })
            }} />
            {task && !subtitle && <span className="valley-job-note">{task}</span>}
            {radioLine}
            {radio && (
              <span className="valley-radio" role="status">
                <Radio size={16} /> <span>{radio}</span>
                <kbd>{controllerActive ? 'D-pad ↑' : 'J'} · Radio</kbd>
              </span>
            )}
          </output>
        )}
        {working && menu === 'Flying' && firstStep && (
          <output className="valley-readout valley-first-step">
            <strong>{firstStep.action}</strong> {firstStep.keys}
          </output>
        )}
      </header>
      {working && menu === 'Flying' && showSubtitles && (line || subtitle || captions.length > 0) && (
        <output className="valley-subtitles valley-readout">
          {line || subtitle}
          {captions.length > 0 && <MissionUpdates updates={captions} />}
        </output>
      )}
      {menu === 'Flying' && (message || reply || answer || showPixels || (intro && !onFootMode && !coach && (settings.help || engineOff))) && (
        <div ref={tip} className="chopper-valley-tip" data-tone={message?.tone}>
          {answer}
          {message || reply ? (
            <>
              {message?.tone === 'danger' && (
                <strong className="chopper-valley-danger">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M10.3 3a2 2 0 0 1 3.4 0l9.1 15.5A2 2 0 0 1 21.1 22H2.9a2 2 0 0 1-1.7-3.5Z" />
                    <path stroke="#a21910" strokeWidth="2.5" strokeLinecap="round" d="M12 9v4.5M12 18v.1" />
                  </svg>
                  Danger
                </strong>
              )}
              <div className="chopper-valley-prompt">
                {reply && <span className="valley-reply">Tap {controllerActive ? actionButton.label : 'X'}  Reply</span>}
                {message?.text.split(/ {4,}/).map((part, index) => <span key={index}>{part}</span>)}
              </div>
              {message?.detail && settings.help && <span data-soft={message.softLanding}>{message.detail}</span>}
            </>
          ) : !showPixels && !answer && (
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
            </div>
          )}
          {showPixels && <output>Pixel size · {pixelLabel}</output>}
        </div>
      )}
      {(working || training) && <div className="valley-curtain" ref={curtain} aria-hidden="true" />}
      {pageTime && menu === 'Flying' && <div className="valley-night-page" role="status">
        <Radio size={22} /> <b>{pageTime}</b> <span>Riverside Dispatch</span></div>}
      {menu === 'Logbook' && log && <Logbook school={log} close={() => schoolActions.current.close()}
        practise={() => actions.current.show('Exercises')}
        choose={id => schoolActions.current.choose(id)} leave={onMainMenu} fromPause={!!pauseAction} />}
      {menu === 'Exercises' && <Approaches current={drill} close={() => actions.current.show(training ? 'Logbook' : 'Paused')} />}
      {menu === 'Book' && book?.millOrders && <MillOrders flight={book.flight} warning={book.warning}
        close={() => actions.current.back()} send={action => deskActions.current.send(action)} />}
      {menu === 'Book' && book && !book.millOrders && <JobBoard {...book} close={() => actions.current.back()} say={sayOver} clickPen={clickPen} fromPause={!!pauseAction}
        startOver={() => actions.current.show('New game')}
        leave={onMainMenu} keep={action => deskActions.current.keep(action)} send={(action, stay) => deskActions.current.send(action, stay)}
        track={i => deskActions.current.track(i)}
        confirm={(recover, choice, restart) => deskActions.current.confirm(book.desk, recover, choice, restart)} />}
      {menu !== 'Flying' && menu !== 'Book' && menu !== 'Logbook' && menu !== 'Exercises' && menu !== 'Sleeping' && (
        <KeyboardDialog globalMenu focusKey={menu} confirmation={menu === 'New game' || menu === 'Save conflict'}
          label={menu === 'Stopped' ? reason : menu}
          className={'menu-overlay valley-menu' + (menu === 'Stopped' ? ' chopper-valley-wreck' : '')}
          onClose={() => menu === 'Save conflict' ? actions.current.show('Paused') :
            error || menu === 'Stopped' ? onMainMenu() : actions.current.back()}>
          {menu === 'Save conflict' && conflict ? (
            <section className="menu-surface valley-new-game">
              <div className="valley-menu-heading">
                <div>
                  <div className="valley-menu-context">{valleyName} · Paused</div>
                  <h2>Choose a save</h2>
                </div>
              </div>
              <p role="alert">{conflict.message} {conflict.day && 'Loading it discards unsaved progress here. '}
                Keeping this session replaces the other save.</p>
              <div className="valley-menu-list">
                {conflict.day && <button data-slot="load" onClick={() => actions.current.resolveSave('load')}>
                  <RotateCcw /> Load other save <span>Day {conflict.day}</span>
                </button>}
                <button data-slot="keep" onClick={() => actions.current.resolveSave('keep')}>
                  <ClipboardList /> Keep this session <span>Day {pauseDay}</span>
                </button>
                <button data-slot="cancel" data-initial-focus onClick={() => actions.current.show('Paused')}>
                  <Pause /> Stay paused
                </button>
              </div>
              <DialogPad back="Pause" />
            </section>
          ) : menu === 'New game' && pauseDay ? (
            <NewGame day={pauseDay} cancel={() => actions.current.back()} start={() => actions.current.newGame()} />
          ) : menu === 'Controls' ? (
            <Controls initial={driving ? 'SUV' : !onFootMode ? 'Helicopter' : climbing ? 'Climbing' : 'On foot'}
              working={working} training={training} pickup={!region}
              back={() => actions.current.back()} />
          ) : menu === 'Settings' ? (
            <section className="menu-surface">
              <div className="valley-menu-heading">
                <h2>Settings</h2>
                <button data-slot="back" onClick={() => actions.current.back()}><ArrowLeft size={17} /> Back</button>
              </div>
              <div className="valley-menu-list">
                <button data-slot="option" data-menu-id="sound" data-initial-focus aria-pressed={settings.sound}
                  onClick={() => change({ sound: !settings.sound })}>
                  <Volume2 /> Sound <span>{settings.sound ? 'On' : 'Off'}</span>
                </button>
                <button data-slot="option" data-menu-id="help" aria-pressed={settings.help}
                  onClick={() => change({ help: !settings.help })}>
                  <CircleHelp /> Help tips <span>{settings.help ? 'On' : 'Off'}</span>
                </button>
                <button data-slot="option" data-menu-id="camera" onClick={() => change({ wide: !settings.wide })}>
                  <Camera /> Camera distance <span>{settings.wide ? 'Wide' : 'Close'}</span>
                </button>
                {getPlatform().kind === 'desktop' && <button data-slot="option" data-menu-id="graphics"
                  aria-describedby="valley-graphics" onClick={() => cycleGraphics(1)}>
                  <Settings /> Graphics <span>{settings.graphics}</span>
                </button>}
                <button data-slot="option" data-menu-id="pixels" aria-keyshortcuts="V" aria-label={'Pixel size · ' + pixelLabel}
                  aria-describedby="valley-pixels" onClick={() => cyclePixels()}>
                  <Grid2X2 /> Pixel size <span>{pixelLabel}</span>
                </button>
                <div className="valley-rumble">
                  <button data-slot="option" data-menu-id="rumble" onClick={() => cycleRumble(1)}>
                    <Gamepad2 /> Controller rumble <span>{settings.rumble}</span>
                  </button>
                  <button data-menu-id="test-rumble" aria-label="Test rumble" disabled={settings.rumble === 'Off'}
                    onClick={() => rumbleTest.current(true)}>Test</button>
                </div>
              </div>
              <p className="valley-rumble-result" role="status">
                {testResult || (settings.rumble === 'Off' ? 'Turn rumble on to test it.' : 'Test sends one strong pulse.')}
              </p>
              {getPlatform().kind === 'desktop' && <p id="valley-graphics">{graphicsHelp[settings.graphics]}</p>}
              <p id="valley-pixels">Auto matches your display. Larger pixels help the game run faster.</p>
              <DialogPad bumpers={['Adjust', step => adjustSetting(step, document.activeElement)]}
                horizontal={(step, current) => current.dataset.menuId !== 'rumble' && adjustSetting(step, current)} />
            </section>
          ) : import.meta.env.DEV && menu === 'Developer panel' ? (
            <DevelopmentPanel close={() => actions.current.back()}
              flight={{ settings, change, driving, freeFlight }} />
          ) : (
            <section className="menu-surface" data-menu-grid={paused && pauseDay ? 'rows' : undefined}>
              <div className="valley-menu-heading" data-scene={paused ? scene : undefined}>
                <div>
                  <div className="valley-menu-context">{trainingFlight ? 'Practice · ' + trainingFlight.title : freeFlight && !region ? 'Free flight' : valleyName}</div>
                  <h2>{menu === 'Stopped' ? reason : menu}</h2>
                </div>
              </div>
              {error && <p>{reason}</p>}
              {paused && trainingFlight && <p>{trainingFlight.brief}</p>}
              {paused && saveProblem && <p role="alert">{saveProblem.message}</p>}
              {paused && (
                <div className="valley-menu-list">
                  <button data-slot="resume" className="valley-play" onClick={() => actions.current.fly(false)}>
                    <Play fill="currentColor" /> {conflict ? 'Choose a save' : onFootMode ? 'Resume' : 'Resume flight'}
                  </button>
                  {training && <button data-slot="retry" aria-keyshortcuts="R" onClick={() => actions.current.fly(true)}>
                    <RotateCcw /> Retry training
                  </button>}
                  {training && <button data-slot="book" aria-keyshortcuts="J" onClick={() => schoolActions.current.open()}
                    data-initial-focus={pauseAction === 'Pilot logbook' || undefined}>
                    <BookOpen /> Pilot logbook <ChevronRight />
                  </button>}
                  {working && !conflict && !firstEvening && <button data-slot="book" aria-keyshortcuts="J" onClick={() => deskActions.current.open('Job board')}
                    data-initial-focus={pauseAction === 'Job board' || undefined}>
                    <ClipboardList /> Job board <ChevronRight />
                  </button>}
                  <button data-slot="controls" onClick={() => actions.current.show('Controls')}>
                    <Gamepad2 /> Controls <ChevronRight />
                  </button>
                  <button data-slot="settings" onClick={() => actions.current.show('Settings')}>
                    <Settings /> Settings <ChevronRight />
                  </button>
                </div>
              )}
              <div className="valley-menu-list">
                {paused && trapped && !conflict && <button data-slot="recover" onClick={() => actions.current.recoverWalker()}>
                  <MapPin /> Return to firm ground
                </button>}
                {paused && drill && <>
                  <button data-slot="retry" aria-keyshortcuts="R" onClick={() => actions.current.retry()}>
                    <RotateCcw /> Retry approach
                  </button>
                  <button data-slot="site" onClick={() => actions.current.show('Exercises')}>
                    <MapPin /> Change exercise <ChevronRight />
                  </button>
                </>}
                {paused && firstEvening && !conflict && <button data-slot="skip" onClick={() => actions.current.skipEvening()}>
                  <Sunrise /> Skip to day 1
                </button>}
                {!error && !training && !conflict && !drill && !(paused && firstEvening) && (
                  <button data-slot="restart" className={paused ? undefined : 'valley-play'}
                    data-initial-focus={pauseAction === 'Restart day' || undefined}
                    onClick={() => working ? deskActions.current.open('Restart day') : actions.current.fly(true)}>
                    <RotateCcw /> {working ? 'Restart day' : 'Reset to ' + landingSites[start].name}
                  </button>
                )}
                {paused && pauseDay && !conflict && <button data-slot="new-game" onClick={() => actions.current.show('New game')}>
                  <Sunrise /> New game <ChevronRight />
                </button>}
                {paused && freeFlight && <button data-slot="site" onClick={onChangeSite}>
                  <MapPin /> Change starting site <ChevronRight />
                </button>}
                <button data-slot="home" onClick={onMainMenu}><House /> Main menu</button>
              </div>
              {paused ? <DialogPad back={conflict ? 'Saves' : 'Resume'}
                bumpers={['Panels', (step, root) => cycleFocus(root,
                  '[data-slot="book"], [data-slot="controls"], [data-slot="settings"]', step)]}
                x={['Controls', openPanel('[data-slot="controls"]')]}
                y={training || (working && !conflict && !firstEvening)
                  ? [training ? 'Logbook' : 'Jobs', openPanel('[data-slot="book"]')]
                  : ['Settings', openPanel('[data-slot="settings"]')]} /> : <DialogPad back="Main menu" />}
            </section>
          )}
        </KeyboardDialog>
      )}
    </main>
  )
}
