import { LightingRenderer, lightingPixelRatio } from './jumping/lightingRender'
import { artPixelRatio, crispPixelRatio, displayPixelSize, snapCamera, DISPLAY_PIXEL_SIZES } from './artPixels'
import { storedArtPixelSize, storeArtPixelSize } from './jumping/playScale'
import { ScreenLayer } from './jumping/screenLayer'
import { WorldRenderer, worldRendererSetting } from './jumping/worldRenderer'
import type { WebGLWorldFrame } from './jumping/worldFrame'
import { castsOnThings, compare3d, PREVIEW_SAVE, showing3d, switch3d, switchCastOnThings } from './jumping/world3d/compare'
import './jumping/world3d/compare.css'
import { GameLoading } from '../arcade/GameLoading'
import { LabLogo } from '../branding/LabLogo'
import { LAB_NAME } from '../branding/lab'
import { lightingForLevel } from './jumping/lightingDefinition'
import { usesRegionLighting } from './jumping/environment'
import { AccountSurface } from '../accounts/AccountSurface'
import { useCloudDownloads } from '../accounts/useCloudDownloads'
import { cloudCheckPending, waitForCloudCheck } from '../accounts/runtime'
import { playgroundLightingWorld } from './jumping/lightingModel'
import { GameCamera } from './jumping/camera'
import { advanceBusEnding, busEndingFrame, BUS_ENDING_SECONDS, createBusDeparture, createBusEnding } from './jumping/busEnding'
import type { BusEnding, EndingCamera } from './jumping/busEnding'
import { drawBusEnding } from './jumping/busEndingRender'
import { levelTerrain } from './jumping/level'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { MenuDevice } from './dialogs/MenuGuide'
import { controlDialog, controllerDialog, dialogControllers } from './hardVacuum/controllerUi'
import { createJumpController, createPlayKeys } from './jumping/input'
import { createJumpTouch } from './jumping/touchInput'
import { cancelGadgetInput } from './jumping/gadgets'
import { JumpingTouchControls } from './jumping/JumpingTouchControls'
import { cancelJumpInput, playerState, respawn, STEP, stepPlayer } from './jumping/model'
import { RenderBlend, renderBlendEnabled } from './jumping/renderBlend'
import { settleRun } from './jumping/challenge'
import { setAnimationCadence } from './jumping/characterAnimation'
import { blankTrial, copyLevel, levelProblems, isHubLevel, isPuzzleLevel, levelRules } from './jumping/level'
import type { JumpLevel, RunLevel } from './jumping/level'
import { campaignProblems, loadCampaign } from './jumping/campaign'
import type { Campaign, CampaignFile } from './jumping/campaign'
import { arrivalLevel, campaignWiringProblems, gameReleased, resolveCampaign, facilityDoorName, facilityRecords, hubCompleteAreas, studioPresentation, facilityStart, GAME_KEYS, hubGrades, hubPresentation, linkOpen, linkedPlace, nextPlace, progressRecords, readFacilitySave, savedGameExists, savedPlace, savedProgress, saveFacilityPlace } from './jumping/facility'
import type { FacilityPlace, HubPlace, FacilitySave, SavedPlace } from './jumping/facility'
import type { HubDoor } from './jumping/hub'
import { AREA_STATE_KEY, captureAreaState, keepsState, levelFingerprint, podsLeft, readAreaState, restoreAreaState, trackAreaProps, writeAreaState } from './jumping/areaState'
import { createRun, formatTime, setWaterEffectsEnabled, stepRun } from './jumping/challenge'
import { createInputRecorder, inputRecording, recordingFileName, recordStep } from './jumping/inputRecording'
import type { Run } from './jumping/challenge'
import { advanceEntranceAnimation, createEntranceAnimation, entranceDuration } from './jumping/goal'
import { GameClock, GameSession, PlaytestHistory } from './jumping/gameSession'
import { createCourseRecords } from './jumping/courseRecords'
import { recordTrial } from './jumping/trials'
import type { TrialRecord } from './jumping/trials'
import { gradeClock } from './jumping/grading'
import { POWER_DOWN_WARNING_SECONDS, powerDownWarning } from './jumping/powerDownWarning'
import type { EntranceAnimation } from './jumping/goal'
import { loadLevelCatalog } from './jumping/levelAssets'
import type { LevelCatalog, LevelFile, LocalLevelEntry } from './jumping/levelAssets'
import { librarySections } from './jumping/libraryOrder'
import type { LibrarySection } from './jumping/libraryOrder'
import { levelFileName } from './jumping/levelFiles'
import { useBuiltInLevels } from './jumping/builtInLevels'
import { LevelThumbnail } from './jumping/LevelThumbnail'
import { LevelProgress } from './jumping/LevelProgress'
import { JumpingDoorDialog, JumpingEndingDialog, JumpingPauseDialog, JumpingResultDialog, JumpingStartDialog } from './jumping/JumpingDialogs'
import type { FacilityPauseActions, StartProgress } from './jumping/JumpingDialogs'
import { DeleteLevelButton, MissingLevelNotice } from './jumping/LevelFileActions'
import { JUMPING_BUILDER, JUMPING_BUILTIN_BUILDER, JUMPING_FACILITY, JUMPING_LIBRARY, JUMPING_START, jumpingRoute, levelPath, playtestPath } from './jumping/routes'
import { JumpingAudioState } from './jumping/audioState'
import { JumpingMotionDiagnostics } from './jumping/motionDiagnostics'
import { HitchMonitor, PerformanceMonitor } from './jumping/performanceMonitor'
import type { PerformanceSnapshot } from './jumping/performanceMonitor'
import { PerformancePanel } from './jumping/PerformancePanel'
import { JumpingDevelopmentPanel } from './jumping/JumpingDevelopmentPanel'
import { AdaptiveLighting } from './jumping/adaptiveLighting'
import { JumpingSoundSession } from './jumping/sound'
import { SoundUnlock } from './soundUnlock'
import { EnableSound } from './EnableSound'
import { clonePreparedLevel, LevelWorkerUnavailable, prepareLevelInWorker } from './jumping/levelPreparation'
import type { PreparedLevel } from './jumping/levelPreparation'
import { createDevLevelRepository } from './jumping/devLevelRepository'
import { useWallTextFont } from './jumping/useWallTextFont'
import { gameStorage, subscribeGameStorage } from '../accounts/profileStorage'
import { loadMusicSettings, musicGain, musicSettingsKey, saveMusicSettings, type MusicSettings } from '../music/musicSettings'
import { musicSource } from '../music/musicSource'
import './jumping/jumping.css'
import './jumping/dialogs.css'
import './jumping/interface.css'

const DevLevelBuilder = import.meta.env.DEV ? lazy(() => import('./jumping/LevelBuilder').then(module => ({ default: module.LevelBuilder }))) : null

/** Where L.A.B.'s music loads from (music/musicSource.ts): `?music=0` turns it off, and automated browsers play
 * without it unless `?music=1`. Production plays it too, since December 11, 2026. Levels choose the songs, so a song
 * named in the address only turns the music on, as `?music=1` does. */
const gameMusicBase = () => musicSource().base
/** Where L.A.B. keeps the player's music volume and mute on this device. */
const MUSIC_SETTINGS_KEY = musicSettingsKey('jumping')
type Screen = 'menu' | 'playing' | 'ending' | 'paused' | 'building' | 'complete'
/** How long the facility waits for an account's first cloud check before using this device's saves. */
const CLOUD_CHECK_WAIT = 8000
/** A level that takes longer than this to prepare says so; anything quicker holds what is on screen. */
const PREPARING_DIALOG_DELAY = 1000
/** How near an open door or bulkhead the robot comes before the place behind it is prepared. */
const PREPARE_AHEAD_RANGE = 300
/** Facility places kept prepared at once; the oldest is dropped first. */
const PREPARED_PLACES = 8
/** While playing, a place that keeps its state saves it this often; pausing, leaving and hiding the page save it too. */
const AREA_AUTOSAVE_MS = 5000
const PLAY_KEYS = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyX', 'KeyE', 'KeyF', 'KeyQ', 'KeyZ', 'Space', 'ShiftLeft', 'ShiftRight', 'Escape'])

type CampaignLoad = { file: CampaignFile; error?: never } | { error: string; file?: never }

export function UntitledJumpingGame({ onExit }: { onExit: () => void }) {
  useEffect(() => {
    const title = document.title
    document.title = `${LAB_NAME} | ${title}`
    return () => { document.title = title }
  }, [])
  useWallTextFont()
  const [catalog, setCatalog] = useState<LevelCatalog | null>(null)
  const [campaign, setCampaign] = useState<CampaignLoad | null>(null)
  const [attempt, setAttempt] = useState(0)
  function retryAssets() {
    setCatalog(null); setCampaign(null); setAttempt(value => value + 1)
  }
  const [stressCatalog, setStressCatalog] = useState<LevelCatalog>({ files: [], errors: [] })
  useEffect(() => {
    if (!import.meta.env.DEV) return
    let active = true
    loadLevelCatalog(import.meta.env.BASE_URL, fetch, '__arcade/jumping-stress-levels/').then(result => {
      if (active) setStressCatalog(result)
    }, error => { if (active) setStressCatalog({ files: [], errors: [error.message] }) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    // Both assets belong to one attempt. A route change can reuse it, a retry replaces it completely.
    const controller = new AbortController(), { signal } = controller
    const request: typeof fetch = (input, init) => fetch(input, { ...init, signal })
    loadLevelCatalog(import.meta.env.BASE_URL, request).then(result => { if (!signal.aborted) setCatalog(result) },
      error => { if (!signal.aborted) setCatalog({ files: [], errors: [error.message] }) })
    loadCampaign(import.meta.env.BASE_URL, request).then(file => { if (!signal.aborted) setCampaign({ file }) },
      error => { if (!signal.aborted) setCampaign({ error: error.message }) })
    return () => controller.abort()
  }, [attempt])
  return catalog ? <JumpingGameSession initialCatalog={catalog} campaignLoad={campaign} retryAssets={retryAssets} stressCatalog={stressCatalog} onExit={onExit} />
    : <GameLoading onExit={onExit} />
}

function JumpingGameSession({ initialCatalog, campaignLoad, retryAssets, stressCatalog, onExit }: {
  initialCatalog: LevelCatalog; campaignLoad: CampaignLoad | null; retryAssets: () => void; stressCatalog: LevelCatalog; onExit: () => void
}) {
  const [screen, setScreen] = useState<Screen>('menu')
  const [session] = useState(() => new GameSession())
  const [playtests] = useState(() => new PlaytestHistory())
  const location = useLocation(), navigate = useNavigate()
  // The level grid shows only at the development library route.
  const libraryRoute = jumpingRoute(location.pathname).screen === 'menu'
  const handledRoute = useRef(''), activePlayKey = useRef(''), builderPath = useRef(JUMPING_BUILTIN_BUILDER)
  const editorPath = useRef(JUMPING_BUILTIN_BUILDER)
  const editorRevision = useRef(0)
  const [routeNotice, setRouteNotice] = useState('')
  const [playerStorage] = useState(() => gameStorage(compare3d ? PREVIEW_SAVE : undefined))
  // The 3D renderer's live comparison (jumping/world3d/compare.ts): which renderer draws, a held frame, hidden controls.
  const [view3d, setView3d] = useState(showing3d)
  const [frozen, setFrozen] = useState(false)
  const [castOnThings, setCastOnThings] = useState(castsOnThings)
  const [hideCompare, setHideCompare] = useState(false)
  const [repository] = useState(() => createDevLevelRepository())
  const builtIn = useBuiltInLevels(repository), devEditing = import.meta.env.DEV && !!repository
  const catalog = devEditing && !builtIn.restoring ? builtIn : initialCatalog
  const [selectedName, setSelectedName] = useState(initialCatalog.files[0]?.fileName ?? '')
  const files = devEditing && !builtIn.restoring ? builtIn.entries : catalog.files
  const selectedEntry = files.find(file => file.fileName === selectedName) ?? files[0]
  const selected = selectedEntry && 'level' in selectedEntry ? selectedEntry : undefined
  const deleting = useRef(false)
  const [deleteError, setDeleteError] = useState('')
  async function deleteFile(file: LocalLevelEntry) {
    if (deleting.current || builtIn.busy) return
    deleting.current = true; setDeleteError('')
    try { await builtIn.remove(file); setRouteNotice('') }
    catch (error) { setDeleteError((error as Error).message) }
    finally { deleting.current = false }
  }
  const [playingFile, setPlayingFile] = useState({ collection: 'built-in', fileName: initialCatalog.files[0]?.fileName ?? '' })
  const [editorFile, setEditorFile] = useState<{ file: LevelFile; key: number } | null>(null)
  const [recordKey, setRecordKey] = useState(initialCatalog.files[0]?.level.id ?? '')
  const glassRef = useRef<SVGSVGElement>(null)
  const rootRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null)
  const [initialRun] = useState(() => createRun(blankTrial()))
  const run = useRef<Run | null>(initialRun)
  const player = useRef(initialRun.player), [keys] = useState(createPlayKeys)
  const playgroundEntrance = useRef<EntranceAnimation | null>(null)
  const audio = useRef<JumpingSoundSession | null>(null)
  const [playback] = useState(() => new SoundUnlock())
  const paintFrame = useRef<() => void>(() => {})
  // WebGL draws the world where the GPU runs it; ?renderer=canvas keeps Canvas (docs/jumping-webgl-renderer.md).
  const [webglSetting] = useState(worldRendererSetting)
  // Canvas draws only what WebGL does not (the studio, a bus ending scene, a browser without WebGL), so it needs no WebGL layers of its own.
  const [lightingRenderer] = useState(() => new LightingRenderer({ backend: 'auto' }))
  const [hitches] = useState(() => new URLSearchParams(window.location.search).get('hitches') === '1' ? new HitchMonitor() : null)
  const [performanceMonitor] = useState(() => import.meta.env.DEV ? new PerformanceMonitor() : null)
  const [devOpen, setDevOpen] = useState(false)
  const devOpenRef = useRef(false), devReturnFocus = useRef<HTMLElement | null>(null)
  const [showPerformance, setShowPerformance] = useState(() => {
    if (!import.meta.env.DEV) return false
    try { return localStorage.getItem('jumping:performance-monitor') === 'true' } catch { return false }
  })
  const performanceEnabled = useRef(showPerformance)
  const [adaptiveLighting] = useState(() => new AdaptiveLighting())
  const [performanceMode, setPerformanceMode] = useState(() => {
    try { return localStorage.getItem('jumping:lighting-performance-mode') !== 'false' } catch { return true }
  })
  const adaptiveEnabled = useRef(performanceMode)
  const [lightingReduced, setLightingReduced] = useState(false)
  function changePerformanceMode(value: boolean) {
    if (!import.meta.env.DEV) return
    adaptiveEnabled.current = value; setPerformanceMode(value)
    adaptiveLighting?.reset(); setLightingReduced(false)
    if (run.current) setWaterEffectsEnabled(run.current, true)
    performanceMonitor?.reset(); setPerformanceSnapshot(null)
    paintFrame.current()
    try { localStorage.setItem('jumping:lighting-performance-mode', String(value)) } catch { /* Keep the choice for this visit. */ }
  }
  // The player's music volume and mute, from Settings (music/musicSettings.ts), kept on this device. Offered only
  // where the game plays music.
  const [hasMusic] = useState(() => gameMusicBase() !== null)
  const [musicSettings, setMusicSettings] = useState<MusicSettings>(() => loadMusicSettings(MUSIC_SETTINGS_KEY))
  const musicSettingsRef = useRef(musicSettings)
  function changeMusicSettings(next: MusicSettings) {
    musicSettingsRef.current = next; setMusicSettings(next)
    audio.current?.setMusicVolume(musicGain(next))
    saveMusicSettings(MUSIC_SETTINGS_KEY, next)
  }
  const [artPixelSize, setArtPixelSize] = useState(storedArtPixelSize)
  const artPixelSizeRef = useRef(artPixelSize)
  function cycleArtPixelSize() {
    const value = DISPLAY_PIXEL_SIZES[(DISPLAY_PIXEL_SIZES.indexOf(artPixelSizeRef.current) + 1) % DISPLAY_PIXEL_SIZES.length]
    artPixelSizeRef.current = value; setArtPixelSize(value)
    performanceMonitor?.reset(); setPerformanceSnapshot(null)
    storeArtPixelSize(value)
    paintFrame.current()
  }
  const settings = {
    pixelSize: artPixelSize, cyclePixelSize: cycleArtPixelSize,
    music: hasMusic ? { ...musicSettings, onChange: changeMusicSettings } : undefined,
  }
  const [performanceSnapshot, setPerformanceSnapshot] = useState<PerformanceSnapshot | null>(null)
  function changePerformance(value: boolean) {
    if (!import.meta.env.DEV) return
    performanceEnabled.current = value; setShowPerformance(value)
    performanceMonitor?.reset(); setPerformanceSnapshot(null)
    try { localStorage.setItem('jumping:performance-monitor', String(value)) } catch { /* Keep the choice for this visit. */ }
  }
  const [audioState] = useState(() => new JumpingAudioState())
  const [result, setResult] = useState({ elapsed: 0, grade: 'A' })
  const [doorTaken, setDoorTaken] = useState('')
  const [challenge, setChallenge] = useState(true)
  const [trial, setTrial] = useState<RunLevel>(initialRun.level)
  const [courseRecords] = useState(() => createCourseRecords(playerStorage, subscribeGameStorage))
  const records = useSyncExternalStore(courseRecords.subscribe, courseRecords.snapshot)
  const { best: bestTime, completed, trials: trialsOf } = records
  const best = bestTime(recordKey)
  // The facility: the place the robot is in and the campaign it follows.
  // A course an exit led into is on the facility's route: leaving it returns to the facility.
  const [facilityWhere, setFacilityWhere] = useState<FacilityPauseActions['where'] | null>(null)
  const whereOf = (place: FacilityPlace): FacilityPauseActions['where'] => place.kind === 'course' && place.via === 'exit' ? 'route' : place.kind
  const [facilityNotice, setFacilityNotice] = useState('')
  const [facilityError, setFacilityError] = useState(''), [outdated, setOutdated] = useState(false), [checkingCloud, setCheckingCloud] = useState(false)
  // Counts addresses followed, so a facility start that waited can tell it was overtaken.
  const routeVisits = useRef(0)
  // A run started from the development library keeps the grid's result dialog and Next level.
  const [libraryRun, setLibraryRun] = useState(false)
  // A notice for the facility to show, paused, once its next place is ready.
  const pendingNotice = useRef('')
  // Returning from a deep link crosses a route boundary. Carry the destination only until that visit.
  const linkedReturn = useRef<FacilityPlace | null>(null)
  // /lab shows the start screen over the robot's place once it is ready; /lab/facility plays it.
  // `facilityReady` is set while a facility place is loaded, so moving between the two keeps it.
  const startPending = useRef(false), startFresh = useRef(false)
  // A new game waiting at the start screen: nothing is saved until Start, so a reload there still offers Start.
  const unstarted = useRef(false)
  const [startScreen, setStartScreen] = useState<'fresh' | 'saved' | null>(null)
  const levelsById = useMemo(() => new Map(catalog.files.map(file => [file.level.id, file.level])), [catalog.files])
  // The campaign file names the opening, the concourse and the escape route; the levels lay out the rest.
  const incomplete = catalog.errors.length > 0 || devEditing && builtIn.missing.length > 0
  const { campaign, campaignError, standalone } = useMemo(() => {
    if (!campaignLoad) return {}
    if (!campaignLoad.file) return { campaignError: campaignLoad.error }
    if (incomplete) return { campaignError: 'The level collection could not be loaded completely.' }
    // Only complete collections without facility areas can play entirely as standalone levels.
    if (catalog.files.length && !catalog.files.some(file => isHubLevel(file.level))) return { standalone: true }
    const campaign = resolveCampaign(campaignLoad.file, levelsById)
    const issues = campaignProblems(campaign, [...levelsById.values()])
    const campaignError = issues[0] ?? campaignWiringProblems(campaign, levelsById)[0]
    return campaignError ? { campaignError } : { campaign }
  }, [campaignLoad, incomplete, catalog.files, levelsById])
  const progressNow = (campaign: Campaign) => {
    const { best, completed } = courseRecords.snapshot()
    return savedProgress(campaign, levelsById, best, completed, playerStorage)
  }
  const savedAreas = useSyncExternalStore(subscribeGameStorage, () => {
    try { return playerStorage.getItem(AREA_STATE_KEY) } catch { return null }
  })
  // The library lists the facility in the order it is played (libraryOrder.ts), and Next level after a library run
  // follows the same order.
  const sections = useMemo(() => librarySections(files, entry => 'level' in entry ? entry.level : undefined, campaign ?? null),
    [files, campaign])
  const tileNumbers = useMemo(() => new Map(sections.flatMap(section => section.entries).map((entry, index) => [entry, index])), [sections])
  const orderedFiles = useMemo(() => sections.flatMap(section => section.entries.filter((entry): entry is LevelFile => 'level' in entry)), [sections])
  const playingFiles = playingFile.collection === 'built-in' ? orderedFiles : []
  const campaignIndex = playingFiles.findIndex(file => file.fileName === playingFile.fileName)
  const nextFile = libraryRun && screen === 'complete' ? playingFiles.slice(campaignIndex + 1).find(file => levelProblems(file.level).length === 0) : undefined
  // Links, the library and the start screen read the same progress, from the saved records' snapshots.
  const progress = useMemo(() => campaign ? savedProgress(campaign, levelsById, bestTime, completed,
    { getItem: () => savedAreas }) : null, [campaign, levelsById, bestTime, completed, savedAreas])
  // The system menu shows the evaluation on the start screen and when pausing in the facility.
  const menuProgress: StartProgress | null = (startScreen || facilityWhere && (screen === 'paused' || screen === 'complete')) && progress
    ? { passed: progress.passed, required: progress.required, complete: progress.complete, wings: progressRecords(campaign!, progress, levelsById, bestTime, trialsOf),
      released: gameReleased(levelsById, completed) } : null
  const unlocked = useMemo(() => new Set(catalog.files.filter(file => standalone || campaign && progress &&
    ((compare3d && !isHubLevel(file.level)) || linkOpen(campaign, progress, levelsById, file.level.id))).map(file => file.fileName)), [catalog.files, standalone, campaign, progress, levelsById])
  // The library highlights the chosen level, or else the first open one, so a new save never starts on a locked tile.
  const highlighted = selected && unlocked.has(selected.fileName) ? selected.fileName : orderedFiles.find(file => unlocked.has(file.fileName) && !isHubLevel(file.level))?.fileName
  /** A section's heading row: its facility area, and in development an Edit button for it. None for the one plain list. */
  function sectionHeading(section: LibrarySection<LocalLevelEntry>, index: number) {
    if (section.kind === 'outside' && sections.length === 1) return null
    const hub = section.hub && 'level' in section.hub ? section.hub : undefined, name = hub?.level.name
    const courses = (count: number) => `${count} ${count === 1 ? 'course' : 'courses'}`
    const [title, detail] = section.kind === 'wing' ? [name ?? `Wing ${section.order}`, `Wing ${section.order} · ${courses(section.entries.length)}`]
      : section.kind === 'dispatch' ? ['Dispatch', `The final course, behind the dispatch door${name ? ` in ${name}` : ''}`]
      : section.kind === 'area' ? [name ?? 'Facility area', hub && campaign && hub.level.id === campaign.start ? 'Facility area · a new game starts here' : 'Facility area']
      : ['Not in the campaign', `${section.entries.length === 1 ? 'A level' : `${section.entries.length} levels`} the facility does not lead to`]
    return <div key={`section-${index}-${hub?.fileName ?? section.kind}`} className={`jumping-library-section jumping-library-${section.kind}`} data-menu-item={devEditing && hub ? true : undefined}>
      {hub && <div className="jumping-library-section-preview" aria-hidden="true"><LevelThumbnail level={hub.level} /></div>}
      <div className="jumping-library-section-text"><h3>{title}</h3><span>{detail}</span></div>
      {devEditing && hub && <button className="jumping-level-edit" data-menu-primary aria-label={`Edit ${hub.level.name}`} disabled={builtIn.refreshing} onClick={() => editFile(hub)}>Edit</button>}
    </div>
  }
  function applyCourseRecords(target: Run | null, playtest: boolean) {
    if (!target || !target.hub && !target.level.triggers.some(t => t.mode === 'coins' && t.count === 'levels')) return
    // Progress switches read the player's records, in playtests too.
    const { best: bestNow, completed: completedNow, trials: trialsNow } = courseRecords.snapshot()
    const records = facilityRecords(levelsById, bestNow, completedNow, campaign)
    if (!target.hub || !isHubLevel(target.level)) {
      settleRun(target, records.levelsCompleted)
      return
    }
    target.hub.grades = hubGrades(target.level, records.grade); target.hub.complete = hubCompleteAreas(target.level, records)
    const place = session.place
    // A studio playtest opens every door; its placards and boards read as they do in the facility.
    if (playtest) {
      target.hub.open = new Set([...target.level.courseDoors, ...target.level.bulkheads].map(door => door.id))
      const shown = studioPresentation(target.level, levelsById, campaign ?? null, campaign ? progressNow(campaign) : undefined, bestNow, completedNow, trialsNow)
      target.hub.placards = shown.placards; target.hub.signs = shown.signs
    } else if (campaign && place?.kind === 'hub') {
      const { open, placards, signs, switched } = hubPresentation(campaign, progressNow(campaign), target.level, levelsById, bestNow, completedNow, trialsNow)
      target.hub.open = open; target.hub.placards = placards; target.hub.signs = signs; target.hub.switched = switched
    }
    // Switches, and the doors and mechanisms they drive, start from the grades.
    settleRun(target, records.levelsCompleted)
  }
  // A record change (including another tab's save) updates the live wiring without replaying the entrance.
  const refreshCourseRecords = useEffectEvent(() => {
    if (run.current && !run.current.finished && (testing || !session.place || session.place.level === run.current.level.id)) {
      applyCourseRecords(run.current, testing)
      if (screenRef.current === 'paused') paintFrame.current()
    }
  })
  useLayoutEffect(() => { refreshCourseRecords() }, [records])
  // A place that could not be saved, as when storage is blocked, is kept for this visit, so the facility still resumes there.
  const unsavedPlace = useRef<SavedPlace | null>(null)
  function keepPlace(place: FacilityPlace) {
    try { saveFacilityPlace(playerStorage, place); unsavedPlace.current = null } catch { unsavedPlace.current = savedPlace(place) }
  }
  const facilitySave = (): FacilitySave => unsavedPlace.current ? { place: unsavedPlace.current } : readFacilitySave(playerStorage)
  const gameExists = () => !!unsavedPlace.current || savedGameExists(playerStorage)
  /**
   * Facility places prepared ahead, so walking through a door opens the place behind it at once. Each is
   * prepared once, as authored; entering it copies that, as Restart does.
   */
  const placePreparations = useRef(new Map<string, { promise: Promise<PreparedLevel>; controller: AbortController }>())
  useEffect(() => {
    const cache = placePreparations.current
    return () => { for (const entry of cache.values()) entry.controller.abort(); cache.clear() }
  }, [catalog.files])
  /** Whether robots that start asleep in this area's charging pods have left them (`podsLeft`). */
  const departedArea = (place: HubPlace, level: JumpLevel) => {
    try { return podsLeft(playerStorage, level, place.arrival.kind === 'door') } catch { return false }
  }
  /** The level a place is played as: a facility area as the robot arrives in it (`arrivalLevel`). */
  const placeLevel = (place: FacilityPlace, level: JumpLevel) => place.kind === 'hub' && isHubLevel(level) ? arrivalLevel(level, place.arrival, departedArea(place, level)) : level
  const placeKey = (place: FacilityPlace) => {
    if (place.kind !== 'hub') return `${place.kind}:${place.level}`
    const level = levelsById.get(place.level)
    return `hub:${place.level}:${place.arrival.kind === 'door' ? place.arrival.id : ''}${level && departedArea(place, level) ? ':departed' : ''}`
  }
  function preparePlace(place: FacilityPlace): Promise<PreparedLevel> | null {
    const key = placeKey(place), cache = placePreparations.current, known = cache.get(key)
    if (known) { cache.delete(key); cache.set(key, known); return known.promise }
    const level = levelsById.get(place.level)
    if (!level) return null
    const controller = new AbortController()
    const promise = prepareLevelInWorker(placeLevel(place, level), { signal: controller.signal, play: true })
    // A failed preparation is tried afresh next time.
    promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key) })
    cache.set(key, { promise, controller })
    for (const [oldest, entry] of cache) {
      if (cache.size <= PREPARED_PLACES) break
      entry.controller.abort(); cache.delete(oldest)
    }
    return promise
  }
  /** A course or escape level prepares where it leads, passed or not, while it is played. */
  function prepareExits(place: FacilityPlace) {
    if (!campaign || place.kind === 'hub') return
    // Its exit door, and the hatch at the top of any ladder that has one.
    const hatches = levelsById.get(place.level)?.climbables.ladders.flatMap((ladder, i) => ladder.hatch ? [i] : []) ?? []
    for (const passed of [true, false]) for (const hatch of [undefined, ...hatches]) {
      const next = nextPlace(campaign, place, null, levelsById, passed, hatch)
      if (next) preparePlace(next)
    }
  }
  const lastPrepareCheck = useRef(0)
  /** In a facility area, prepare what lies behind each open door and bulkhead the robot is near. */
  const prepareNearby = useEffectEvent((now: number) => {
    if (now - lastPrepareCheck.current < 250 || screenRef.current !== 'playing') return
    lastPrepareCheck.current = now
    const place = session.place, current = run.current
    if (place?.kind !== 'hub' || !current?.hub || !isHubLevel(current.level) || current.level.id !== place.level || !campaign) return
    const { x, y } = player.current, hub = current.hub
    const near = (door: { id: string; x: number; y: number }) => (hub.open.has(door.id) || hub.switched.has(door.id))
      && Math.abs(door.x - x) < PREPARE_AHEAD_RANGE && Math.abs(door.y - y) < PREPARE_AHEAD_RANGE
    const departures: HubDoor[] = [...current.level.courseDoors.filter(near).map(door => ({ kind: 'course' as const, door })),
      ...current.level.bulkheads.filter(near).map(door => ({ kind: 'bulkhead' as const, door }))]
    for (const departure of departures) { const next = nextPlace(campaign, place, departure, levelsById); if (next) preparePlace(next) }
  })
  function enterPlace(place: FacilityPlace) {
    const level = levelsById.get(place.level)
    if (!level) { leaveFacility('That part of the facility is unavailable.'); return }
    const play = placeLevel(place, level)
    void beginPlay(play, false, place.kind === 'hub' ? `hub:${level.id}` : level.id, true, preparePlace(place), place)
  }
  async function startFacility(destination?: FacilityPlace | null) {
    setFacilityError('')
    const visit = routeVisits.current
    if (!campaign) { leaveFacility('This collection has no facility.'); return }
    // Saves from another device, including where the robot was, load before it is placed here.
    if (cloudCheckPending()) {
      setCheckingCloud(true)
      await waitForCloudCheck(CLOUD_CHECK_WAIT)
      setCheckingCloud(false)
    }
    // Another address was followed meanwhile.
    if (visit !== routeVisits.current) return
    // Read before the robot is placed, which autosaves its place.
    startFresh.current = !gameExists()
    enterPlace(destination ?? facilityStart(campaign, progressNow(campaign), facilitySave(), levelsById))
  }
  /** Leave the start screen for the facility's own address, keeping the robot where it is. Back returns. */
  function continueFromStart() { navigate({ pathname: JUMPING_FACILITY, search: location.search }) }
  /** Erase the save, then wake again in the opening, at the facility's own address. */
  function restartGame() {
    let notice = ''
    unsavedPlace.current = null; session.forgetAttempt()
    try { for (const key of GAME_KEYS) playerStorage.removeItem(key) }
    catch { notice = 'Saved progress could not be erased on this device.' }
    courseRecords.reset()
    navigate({ pathname: JUMPING_FACILITY, search: location.search }, { state: { restart: true, ...notice ? { notice } : {} } })
  }
  // Where the robot was going when the page turned out to be older than the deployed game.
  const reloadPlace = useRef<FacilityPlace | null>(null)
  /** The facility cannot go on; say why, with a way to try again or leave. `outdated` offers a reload first. */
  function leaveFacility(notice = 'The facility is unavailable.', outdated = false) {
    setOutdated(outdated)
    // Leaving cancels the preparation that failed, so it ends here: a room still held on screen would hide the notice.
    session.leave(); endPreparation(); setFacilityWhere(null)
    // A notice that sent the robot here, such as a refused link, still says why.
    const pending = pendingNotice.current; pendingNotice.current = ''
    setFacilityError(pending ? `${pending} ${notice}` : notice); changeScreen('menu')
  }
  function retryFacility() {
    if (!campaign) { retryAssets(); return }
    // Preparation can also fail on a deep link. Revisit that address with the loaded assets.
    setFacilityError('')
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: location.state })
  }
  /**
   * Reload into the deployed game, at the door the robot was going through. A link is followed again from its own
   * address, and a new game still waiting to start has nothing to keep.
   */
  function reloadGame() {
    const place = reloadPlace.current
    if (place && !startPending.current && location.pathname.replace(/\/$/, '') === JUMPING_FACILITY) keepPlace(place)
    window.location.reload()
  }
  /** The destination becomes the resume point only after it opens. */
  function goToPlace(place: FacilityPlace) {
    if (location.pathname.replace(/\/$/, '') === JUMPING_FACILITY) { enterPlace(place); return }
    linkedReturn.current = place
    navigate({ pathname: JUMPING_FACILITY, search: location.search }, { replace: true })
  }
  /** Leaving a course returns the robot where it came from, as an F does. */
  function leaveCourse() {
    const place = session.place
    if (place?.kind === 'course') goToPlace(place.back); else leaveFacility()
  }
  // Untimed places keep their state between visits (`areaState.ts`); the facility resets its timed courses.
  const lastAreaSave = useRef(''), lastAreaAutosave = useRef(0)
  /** The level of the facility place now playing, when it keeps its state. */
  function statefulLevel(): JumpLevel | null {
    const place = session.place, current = run.current
    if (!place || !current || current.level.id !== place.level) return null
    const level = levelsById.get(place.level)
    return level && keepsState(level) ? level : null
  }
  /** Save the state of the place now playing. An unchanged state is not written again. */
  function saveArea() {
    const level = unstarted.current ? null : statefulLevel(), current = run.current
    // A course that keeps its state is cleared when finished, not saved; a facility area finishes only at a door.
    if (!level || !current || current.finished && !current.hub) return
    const state = captureAreaState(current, levelFingerprint(level)), text = `${level.id}\n${JSON.stringify(state)}`
    if (text === lastAreaSave.current) return
    try { writeAreaState(playerStorage, level.id, state); lastAreaSave.current = text } catch { /* Saved at the next chance. */ }
  }
  /** Forget a place's saved state, as when it restarts as authored or is finished. */
  function clearArea(id: string) {
    lastAreaSave.current = ''
    try { writeAreaState(playerStorage, id, null) } catch { /* The next save replaces it. */ }
  }
  const [saveError, setSaveError] = useState(false)
  const terrain = useRef(levelTerrain(initialRun.level))
  const activeLevel = useRef<JumpLevel>(initialRun.level), rules = useRef(levelRules(initialRun.level))
  const [activeLevelName, setActiveLevelName] = useState(initialRun.level.name)
  const [builderStarted, setBuilderStarted] = useState(false), [testing, setTesting] = useState(false)
  const jumpQueue = useRef<boolean[]>([]), keyboardJump = useRef(false)
  const [controller] = useState(createJumpController)
  const [touch] = useState(createJumpTouch)
  const [touchAvailable, setTouchAvailable] = useState(() => matchMedia('(pointer: coarse)').matches)
  // Incoming cloud saves apply at a safe point: the library, or a facility area between courses.
  useCloudDownloads(screen === 'menu' || facilityWhere === 'hub' && (screen === 'playing' || screen === 'paused'))
  // `preparing` names the level in the Preparing level dialog, shown only once preparation is slow.
  // `busy` covers the whole preparation (`aria-busy`); `holding` keeps a facility frame on screen meanwhile.
  const [preparing, setPreparing] = useState<string | null>(null), [busy, setBusy] = useState(false), [holding, setHolding] = useState(false)
  function endPreparation() { setPreparing(null); setBusy(false); setHolding(false) }
  const preparedStart = useRef<PreparedLevel | null>(null)
  useEffect(() => () => {
    routeVisits.current++
    session.cancel()
  }, [location.key, session])
  const screenRef = useRef<Screen>('menu')
  // Development builds record every run's controls, so a studio playtest can download it (inputRecording.ts).
  const inputRecorder = useRef(import.meta.env.DEV ? createInputRecorder() : null)
  const endingScene = useRef<BusEnding | null>(null), lastCamera = useRef<EndingCamera>({ x: 0, y: 0, zoom: 1 })
  const pauseReturn = useRef<'playing' | 'ending'>('playing')
  const [endingPhase, setEndingPhase] = useState('')
  const [device, setDevice] = useState<string>()
  const connected = !!device
  const [pauseReason, setPauseReason] = useState('')
  const [metrics, setMetrics] = useState({ state: 'Ready', elapsed: 0, grade: 'A', remaining: 0, warning: false })

  /** `quiet` opens the paused screen without the pause sound, as the start screen does. */
  function changeScreen(next: Screen, reason?: string, quiet = false) {
    if (compare3d && next !== 'playing') setFrozen(false)
    if (next === 'paused' && screenRef.current === 'playing') saveArea()
    if (next === 'paused' && (screenRef.current === 'playing' || screenRef.current === 'ending')) pauseReturn.current = screenRef.current
    if (next === 'menu' || next === 'building' || next === 'playing' && screenRef.current !== 'paused') endingScene.current = null
    if (next !== screenRef.current) { performanceMonitor?.reset(); adaptiveLighting?.suspend() }
    if (next === 'menu' || next === 'building') {
      setPerformanceSnapshot(null); adaptiveLighting?.reset(); setLightingReduced(false)
      if (run.current) setWaterEffectsEnabled(run.current, true)
    }
    // The bus ending plays on from the level's own sound: the bus idling as it was, then pulling away.
    if (next !== 'ending') audio.current?.silence()
    // The music plays on through every screen (docs/jumping-music.md): down while paused, out under the bus ending.
    audio.current?.setMusicMood(next === 'ending' || next === 'paused' && screenRef.current === 'ending' ? 'ending' : next === 'paused' ? 'paused' : 'playing')
    if (next === 'paused' && screenRef.current === 'playing' && !reason && !quiet) audio.current?.pauseCue()
    audioState.reset(player.current, run.current)
    // A direction, walk or crouch still held as play begins carries on; everything else takes a fresh press.
    if (next === 'playing') keys.begin(); else keys.clear()
    controller.reset(); touch.reset(); cancelJumpInput(player.current)
    if (run.current) cancelGadgetInput(run.current)
    jumpQueue.current = []; keyboardJump.current = false
    screenRef.current = next; setScreen(next)
    if (next === 'playing' && unstarted.current) {
      unstarted.current = false
      if (session.place) keepPlace(session.place)
    }
    if (next === 'building' || next === 'menu') lightingRenderer.release()
    if (next === 'paused') setPauseReason([reason, !quiet && hitches?.report()].filter(Boolean).join(' '))
    else setStartScreen(null)
    if (next === 'playing') hitches?.reset()
  }
  function changeDevOpen(open: boolean) {
    if (!import.meta.env.DEV) return
    if (open) devReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    devOpenRef.current = open; setDevOpen(open)
    // Clear held inputs and audio without changing the screen behind the panel.
    changeScreen(screenRef.current)
    performanceMonitor?.reset(); adaptiveLighting?.suspend()
  }
  useLayoutEffect(() => {
    if (!devOpen && devReturnFocus.current) {
      devReturnFocus.current.focus({ preventScroll: true }); devReturnFocus.current = null
    }
  }, [devOpen])
  useLayoutEffect(() => {
    if (screen === 'playing' || screen === 'ending') canvasRef.current?.focus({ preventScroll: true })
  }, [screen])
  // The lab's trial log (`trials.ts`): the course try now running, logged once when it ends. Studio
  // playtests and facility areas run no tries. `tryKey` is the record key of the course being played.
  const tryKey = useRef<{ key: string; playtest: boolean }>({ key: '', playtest: true })
  function beginTry(target: Run | null) {
    session.begin(target, tryKey.current.key, tryKey.current.playtest)
  }
  /**
   * End the try now running: passed or failed when `finished`, otherwise restarted, unless the clock never
   * started. A try past D is a fail however it ends. `leaving` a place that resumes logs nothing.
   */
  function endTry(finished: boolean, { leaving = false, newBest = false } = {}): TrialRecord | null {
    const current = session.end(finished, leaving)
    if (!current) return null
    try { return recordTrial(playerStorage, current.key, current.outcome, newBest) }
    catch { return null }
  }
  // Closing or leaving the game mid-try abandons it, as Restart does.
  const abandonTry = useEffectEvent(() => { endTry(false, { leaving: true }) })
  useEffect(() => {
    const hide = (event: PageTransitionEvent) => { if (!event.persisted) abandonTry() }
    window.addEventListener('pagehide', hide)
    return () => { window.removeEventListener('pagehide', hide); abandonTry() }
  }, [])
  function resetPosition() {
    endingScene.current = null; pauseReturn.current = 'playing'
    performanceMonitor?.reset(); setPerformanceSnapshot(null)
    adaptiveLighting?.reset(); setLightingReduced(false)
    if (preparedStart.current?.run) {
      const world = clonePreparedLevel(preparedStart.current)
      endTry(false); beginTry(world.run)
      run.current = world.run; player.current = world.player!
      // A place that keeps its state restarts as authored, and forgets what was saved.
      const stateful = statefulLevel()
      if (stateful && world.run) { trackAreaProps(world.run); clearArea(stateful.id) }
      applyCourseRecords(world.run, testing)
      lightingRenderer.state.reset()
      if (world.lighting) lightingRenderer.prepare(world.run?.level ?? world.level, world.lighting)
    }
    else respawn(player.current)
    playgroundEntrance.current = run.current ? null : createEntranceAnimation(player.current, levelTerrain(activeLevel.current), activeLevel.current.entrance)
    keys.clear(); controller.reset(); touch.reset()
    jumpQueue.current = []; keyboardJump.current = false
    canvasRef.current?.focus({ preventScroll: true })
  }
  /**
   * `facilityArea` marks a facility place, which the start screen and the facility's address share once loaded.
   * `ahead` is that place's preparation, often already finished (`preparePlace`).
   */
  async function beginPlay(level: JumpLevel, fromBuilder: boolean, key: string, facilityArea = false, ahead: Promise<PreparedLevel> | null = null, destination: FacilityPlace | null = null) {
    const request = session.prepare(destination), { controller } = request
    // Moving on from a course mid-try abandons that try.
    endTry(false, { leaving: true })
    // Moving between facility places, what is on screen holds, as a door closing behind the robot would,
    // while the opening screen covers the facility's first place. Elsewhere the current screen stays.
    const hold = facilityArea && screenRef.current !== 'menu' && screenRef.current !== 'building'
    unstarted.current = false
    changeScreen(fromBuilder ? 'building' : 'menu'); setBusy(true); setHolding(hold)
    // Only a slow preparation shows the Preparing level dialog, with its Cancel.
    const slow = facilityArea && !hold ? undefined
      : setTimeout(() => { if (session.pending === request) setPreparing(level.name) }, PREPARING_DIALOG_DELAY)
    try {
      // A preparation made ahead that failed, perhaps timed out in the background, is tried again here.
      const prepared = await (ahead?.catch(() => prepareLevelInWorker(level, { signal: controller.signal, play: true }))
        ?? prepareLevelInWorker(level, { signal: controller.signal, play: true }))
      if (controller.signal.aborted) return
      preparedStart.current = prepared
      const world = clonePreparedLevel(prepared)
      // An untimed facility place picks up where it was left. The prepared start stays as authored, for Restart.
      const stateful = !fromBuilder && destination?.level === level.id ? levelsById.get(level.id) : undefined
      if (world.run && stateful && keepsState(stateful)) {
        trackAreaProps(world.run)
        const saved = readAreaState(playerStorage, stateful)
        if (saved) restoreAreaState(world.run, saved)
      }
      if (!session.activate(request)) return
      setFacilityWhere(destination ? whereOf(destination) : null)
      lastAreaSave.current = ''
      run.current = world.run; player.current = world.player!
      tryKey.current = { key, playtest: fromBuilder }; beginTry(world.run)
      applyCourseRecords(world.run, fromBuilder)
      lightingRenderer.state.reset()
      if (world.lighting) lightingRenderer.prepare(world.run?.level ?? world.level, world.lighting)
      activePlayKey.current = location.key
      if (world.run) { setTrial(world.run.level); setRecordKey(key) }
      else { activeLevel.current = world.level; setActiveLevelName(world.level.name); terrain.current = levelTerrain(world.level); rules.current = levelRules(world.level) }
      playgroundEntrance.current = world.run ? null : createEntranceAnimation(player.current, terrain.current, activeLevel.current.entrance)
      setChallenge(!!world.run); setTesting(fromBuilder); setSaveError(false); changeScreen('playing'); paintFrame.current()
      // A failed, cancelled or superseded preparation must leave the last playable location intact.
      unstarted.current = !!session.place && !fromBuilder && startPending.current && startFresh.current
      if (session.place && !fromBuilder && !unstarted.current) keepPlace(session.place)
      session.ready = facilityArea
      if (facilityArea && session.place && !fromBuilder) prepareExits(session.place)
      const notice = pendingNotice.current; pendingNotice.current = ''
      // Opening the facility stops at the start screen, which also shows why a refused link landed here.
      if (startPending.current && session.place && !fromBuilder) {
        startPending.current = false; setStartScreen(startFresh.current ? 'fresh' : 'saved'); changeScreen('paused', notice, true)
      }
      // A refused link lands here: pause on arrival so its reason is read before play.
      else if (notice) changeScreen('paused', notice)
    } catch (error) {
      if (controller.signal.aborted) return
      activePlayKey.current = ''
      const outdated = error instanceof LevelWorkerUnavailable
      reloadPlace.current = outdated ? destination : null
      if (destination) { leaveFacility(`Could not open “${level.name}”: ${(error as Error).message}`, outdated); return }
      setTesting(false); reportProblem(`Could not open “${level.name}”: ${(error as Error).message}`)
    } finally {
      clearTimeout(slow)
      if (session.pending === request) { session.pending = null; endPreparation() }
    }
  }
  function startChallenge() { resetPosition(); changeScreen('playing') }
  /** Save the current run's input recording as a file, for a regression test. */
  function downloadRecording() {
    const recorder = inputRecorder.current, recording = recorder && recorder.run === run.current ? inputRecording(recorder) : null
    if (!recording) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(recording, null, 2) + '\n'], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url; link.download = recordingFileName(recording); link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const recordingDownload = import.meta.env.DEV && testing && challenge ? downloadRecording : undefined
  function startFile(file: LevelFile, place: FacilityPlace | null = null) {
    setSelectedName(file.fileName)
    if (levelProblems(file.level).length) return
    setPlayingFile({ collection: 'built-in', fileName: file.fileName })
    void beginPlay(file.level, false, file.level.id, false, null, place)
  }
  function startStressFile(file: LevelFile) {
    setPlayingFile({ collection: 'development', fileName: file.fileName }); setLibraryRun(true)
    void beginPlay(file.level, false, `stress:${file.level.id}`)
  }
  function visit(path: string, state = {}) {
    // The comparison keeps its switch in the address through the library and its courses.
    navigate(compare3d && (path === JUMPING_LIBRARY || jumpingRoute(path).screen === 'level') ? { pathname: path, search: location.search } : path,
      { state: { from: location.pathname, ...state } })
  }
  function returnTo(path: string) {
    if (location.state?.from === path) navigate(-1)
    else visit(path)
  }
  // Only a run started from the development library goes back to its grid. The studio, its
  // playtests and everything else are part of the game, and return to the facility.
  const backToLibrary = import.meta.env.DEV && libraryRun && !testing
  /** Leave a run or the studio. */
  function showMenu() {
    const library = backToLibrary && screenRef.current !== 'building'
    // A stress level plays in place, on the library's own address.
    if (library && location.pathname === JUMPING_LIBRARY) {
      setTesting(false); changeScreen('menu')
    } else returnTo(library ? JUMPING_LIBRARY : JUMPING_FACILITY)
  }
  const levelsLabel = backToLibrary ? 'Level menu' : 'Return to the facility'
  /** The game has just been finished in the facility: the bus has left the escape route's last level. */
  const gameEnding = facilityWhere === 'route' && !testing && !!menuProgress && result.grade !== 'F' && isPuzzleLevel(trial)
    && (trial.goal.kind === 'bus' || trial.goal.ending === 'bus')
  function playFile(file: LevelFile) {
    if (!unlocked.has(file.fileName)) return
    setSelectedName(file.fileName)
    if (!levelProblems(file.level).length) visit(levelPath('built-in', file.fileName))
  }
  function editFile(file: LevelFile) { if (devEditing) visit(levelPath('built-in', file.fileName, true)) }
  function openBuilder() { if (devEditing) returnTo(builderPath.current) }
  function builderFileChanged(fileName?: string) {
    const path = fileName ? levelPath('built-in', fileName, true) : JUMPING_BUILTIN_BUILDER
    editorPath.current = path; builderPath.current = path
    if (path !== location.pathname) navigate(path, { replace: true, state: location.state })
  }
  function testLevel(level: JumpLevel) {
    const path = playtestPath(builderPath.current, level.id)
    const testId = playtests.add(level, path, builderPath.current)
    navigate(path, { state: { from: builderPath.current, testId } })
  }
  function startTest(level: JumpLevel) { void beginPlay(level, true, level.id) }
  /** A problem opening a level: the library shows it in place, and anywhere else the facility shows it, paused. */
  function reportProblem(notice: string) {
    if (import.meta.env.DEV && libraryRoute) { changeScreen('menu'); setRouteNotice(notice); return }
    const fromLibrary = import.meta.env.DEV && (compare3d || location.state?.from === JUMPING_LIBRARY)
    navigate(fromLibrary ? JUMPING_LIBRARY : JUMPING_START, { replace: true, state: { notice } })
  }
  function cancelPreparation() {
    const destination = session.pending?.place
    session.cancel(); endPreparation()
    if (destination && screen !== 'building') { leaveFacility('Stopped before the next area opened.'); return }
    const fromLibrary = import.meta.env.DEV && location.state?.from === JUMPING_LIBRARY
    navigate(screen === 'building' ? builderPath.current : fromLibrary ? JUMPING_LIBRARY : JUMPING_START, { replace: true })
  }
  const followRoute = useEffectEvent(() => {
    if (handledRoute.current === location.key) return
    routeVisits.current++
    const route = jumpingRoute(location.pathname)
    startPending.current = route.screen === 'start'
    setRouteNotice(''); endPreparation()
    // Leave for the facility, which shows why, paused, when it arrives.
    const toFacility = (notice: string) => navigate(JUMPING_START, { replace: true, state: { notice } })
    if (!devEditing && location.pathname.startsWith(JUMPING_BUILDER)) {
      navigate(JUMPING_START, { replace: true }); return
    }
    // The library also launches independent stress levels in place. Handle
    // its route now so a late repository read cannot reset an active run.
    if (devEditing && builtIn.restoring && route.screen !== 'menu') return
    const inFacility = route.screen === 'start' || route.screen === 'facility'
    if (!inFacility && session.place) { saveArea(); session.leave(); setFacilityWhere(null) }
    if (inFacility || route.screen === 'level') {
      if (!campaignLoad) return
      if (campaignError) {
        handledRoute.current = location.key
        leaveFacility(campaignError)
        return
      }
    }
    const destination = linkedReturn.current
    linkedReturn.current = null
    if (inFacility) {
      const notice = typeof location.state?.notice === 'string' ? location.state.notice : ''
      setTesting(false); setLibraryRun(false)
      handledRoute.current = location.key
      // Continue, Back and Forward move between the start screen and the facility without reloading the robot's place.
      if (session.ready && !location.state?.restart && (screenRef.current === 'playing' || screenRef.current === 'paused')) {
        startPending.current = false
        if (route.screen === 'start') { setStartScreen(gameExists() ? 'saved' : 'fresh'); changeScreen('paused', notice, true) }
        else changeScreen(notice ? 'paused' : 'playing', notice)
        return
      }
      pendingNotice.current = notice
      void startFacility(route.screen === 'facility' && !location.state?.restart ? destination : null)
      return
    }
    // The level library is a development tool; everyone else plays the facility.
    if (route.screen === 'menu' && !import.meta.env.DEV) { navigate(JUMPING_START, { replace: true }); return }
    if (route.screen === 'missing') { toFacility('That link is unavailable.'); return }
    if (route.screen === 'playtest') {
      const draft = playtests.get(location.state?.testId)
      if (draft?.path === location.pathname) {
        builderPath.current = draft.builderPath
        if (editorPath.current !== draft.builderPath) {
          editorPath.current = draft.builderPath
          setEditorFile({ file: { fileName: route.file?.fileName ?? levelFileName(draft.level.name), level: copyLevel(draft.level) }, key: ++editorRevision.current })
          setBuilderStarted(true)
        }
        if (activePlayKey.current === location.key) changeScreen('playing')
        else startTest(draft.level)
        handledRoute.current = location.key
        return
      }
      // Draft links require a session snapshot; saved playtests can reload from the repository.
      if (!route.file) {
        navigate(JUMPING_LIBRARY, { replace: true, state: { notice: 'This draft playtest has expired. Open the level in Studio to test it again.' } })
        return
      }
    }
    if (route.screen === 'menu') {
      setTesting(false); setLibraryRun(false); changeScreen('menu')
      if (typeof location.state?.notice === 'string') setRouteNotice(location.state.notice)
    } else {
      if (route.screen === 'builder' && builderStarted && editorPath.current === location.pathname) {
        builderPath.current = location.pathname; changeScreen('building')
        handledRoute.current = location.key
        return
      }
      const target = route.screen === 'level' ? route : route.file
      const file = target && catalog.files.find(file => file.fileName === target.fileName)
      if (target) {
        setSelectedName(target.fileName)
        if (!file) {
          if (route.screen === 'level') { toFacility(`Could not find ${target.fileName}.`); return }
          setTesting(false); reportProblem(`Could not find ${target.fileName}. Choose another level.`)
          return
        }
      }
      if (route.screen === 'level' && file) {
        if (!unlocked.has(file.fileName)) {
          setSelectedName(catalog.files[0]?.fileName ?? '')
          toFacility(isHubLevel(file.level) ? `${file.level.name} is part of the facility. Walk there through its doors.`
            : `${file.level.name} is locked. Pass the courses before it in its wing to open its door.`); return
        }
        if (levelProblems(file.level).length) { toFacility(`${file.level.name} needs repair before it can be played.`); return }
        // From the library, a course keeps the level grid's result dialog. A link into a course with a
        // door belongs to the facility: finishing or leaving returns the robot to that door.
        const fromLibrary = import.meta.env.DEV && location.state?.from === JUMPING_LIBRARY
        setLibraryRun(fromLibrary)
        const place = fromLibrary || !campaign ? null : linkedPlace(campaign, levelsById, file.level.id)
        if (activePlayKey.current === location.key) {
          if (place) { session.place = place; setFacilityWhere(whereOf(place)); keepPlace(place) }
          setTesting(false); changeScreen('playing')
        } else startFile(file, place)
      } else if (route.screen === 'playtest' && file) {
        if (levelProblems(file.level).length) { reportProblem('This level needs repair before it can be played.'); return }
        const path = levelPath(route.file!.source, file.fileName, true)
        if (!builderStarted || editorPath.current !== path) {
          setEditorFile({ file: { ...file, level: copyLevel(file.level) }, key: ++editorRevision.current })
          editorPath.current = path
        }
        builderPath.current = path; setBuilderStarted(true)
        if (activePlayKey.current === location.key) { setTesting(true); changeScreen('playing') }
        else startTest(file.level)
      } else if (route.screen === 'builder') {
        if (editorPath.current !== location.pathname) {
          setEditorFile(file ? { file: { ...file, level: copyLevel(file.level) }, key: ++editorRevision.current } : null)
          editorPath.current = location.pathname
        }
        builderPath.current = location.pathname
        setBuilderStarted(true); changeScreen('building')
      }
    }
    handledRoute.current = location.key
  })
  // Router/catalog changes transition the running game and retained editor together.
  // This synchronizes imperative input, audio and preparation work after commit.
  useEffect(() => { followRoute() }, [location.key, location.pathname, catalog.files, builtIn.restoring, builtIn.busy, campaignLoad, campaign, campaignError])
  // The run whose finish was handled. A course opened from a link returns to the facility by address,
  // so frames keep coming while the next place loads; the finish is handled once, or a second pass
  // would read the record just saved as the previous best.
  const finishRun = useEffectEvent(() => {
    if (!run.current || screenRef.current !== 'playing' || !session.claimFinish(run.current)) return
    // In the facility, a hub run ends at the door the robot took, without a record.
    const place = session.place
    if (place?.kind === 'hub') {
      saveArea()
      const next = campaign && nextPlace(campaign, place, run.current.hub?.departure ?? null, levelsById)
      if (next) enterPlace(next)
      else { pendingNotice.current = 'That door leads nowhere yet.'; enterPlace(place) }
      return
    }
    // Elsewhere, as in a studio playtest, a facility area ends at its door with no record.
    const departure = run.current.hub?.departure
    if (run.current.hub) {
      // Named as the facility names it: by where it leads.
      const to = departure && facilityDoorName(levelsById)(departure.door)
      setDoorTaken(`Left through ${departure?.kind === 'bulkhead' ? 'the bulkhead' : 'the level door'}${to ? ` to ${to}` : ''}.`)
      changeScreen('complete'); return
    }
    const previousBest = bestTime(recordKey)
    const timed = run.current.level.timing !== 'untimed', newBest = timed && (previousBest === null || run.current.elapsed < previousBest)
    const trials = endTry(true, { newBest })
    setResult({ elapsed: run.current.elapsed, grade: run.current.grade ?? 'A' })
    // A hatch still earns its regular grade. Only the normal exit earns a level-switch pass.
    const usedExitDoor = !run.current.exit?.hatch && run.current.level.climbables.ladders.some(ladder => !!ladder.hatch)
    const saved = testing || courseRecords.finish(recordKey, !run.current.failed, timed ? run.current.elapsed : null, usedExitDoor)
    setSaveError(!saved)
    // Finishing an untimed course, such as the escape route's last level, starts it afresh next time.
    const stateful = !testing && statefulLevel()
    if (stateful && !run.current.failed) clearArea(stateful.id)
    // A facility course returns the robot to its door, where the placard shows
    // the record; the live region announces it instead of a result dialog.
    if (place && campaign && !testing) {
      const level = run.current.level, { elapsed, failed, grade } = run.current
      // A personal best says which trial set it, so practice shows where it paid off.
      const trial = trials ? `, trial ${trials.bestTry}` : ''
      if (level.timing !== 'untimed') setFacilityNotice(failed ? `${level.name} not passed. ${formatTime(elapsed)}.`
        : `${level.name} passed. Grade ${grade}, ${formatTime(elapsed)}${newBest ? `, personal best${trial}` : ''}.`)
      const next = nextPlace(campaign, place, null, levelsById, !failed, run.current.exit?.hatch?.ladder)
      if (next) { goToPlace(next); return }
    }
    const goal = run.current.level.goal
    if (!run.current.failed && !run.current.exit?.hatch && goal && (goal.kind === 'bus' || goal.ending === 'bus')) {
      endingScene.current = goal.kind === 'bus'
        ? createBusDeparture(goal, player.current, lastCamera.current)
        : createBusEnding(run.current.level.width, goal.y, player.current, lastCamera.current)
      if (goal.kind === 'bus') run.current.busDeparture = endingScene.current
      setEndingPhase(busEndingFrame(endingScene.current).phase)
      changeScreen('ending')
    } else changeScreen('complete')
  })
  function skipEnding() {
    if (screenRef.current !== 'ending' || !endingScene.current) return
    advanceBusEnding(endingScene.current, BUS_ENDING_SECONDS)
    changeScreen('complete')
  }
  const advanceEnding = useEffectEvent((dt: number) => {
    if (screenRef.current !== 'ending' || !endingScene.current || devOpenRef.current || document.hidden) return
    const finished = advanceBusEnding(endingScene.current, dt)
    setEndingPhase(busEndingFrame(endingScene.current).phase)
    if (finished) changeScreen('complete')
  })
  function compareView() {
    setView3d(switch3d())
    paintFrame.current()
    canvasRef.current?.focus({ preventScroll: true })
  }
  function castOnThingsSwitch() {
    setCastOnThings(switchCastOnThings())
    paintFrame.current()
    canvasRef.current?.focus({ preventScroll: true })
  }
  function freezeFrame() {
    setFrozen(value => !value)
    canvasRef.current?.focus({ preventScroll: true })
  }
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (import.meta.env.DEV && (event.code === 'Backquote' || event.key === '`') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && !event.isComposing && !preparing
      && !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))) {
      event.preventDefault()
      if (!event.repeat) changeDevOpen(!devOpenRef.current)
      return
    }
    if (devOpenRef.current) return
    if (compare3d && screenRef.current === 'playing' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && !testing) {
      if (event.code === 'KeyV') { event.preventDefault(); compareView(); return }
      if (event.code === 'KeyP') { event.preventDefault(); freezeFrame(); return }
      if (event.code === 'KeyH') { event.preventDefault(); setHideCompare(value => !value); return }
      if (event.code === 'KeyK') { event.preventDefault(); castOnThingsSwitch(); return }
    }
    if (screenRef.current === 'ending' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (event.target instanceof HTMLButtonElement) return
      if (event.code === 'Escape' || event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault()
        if (!event.repeat) { if (event.code === 'Escape') changeScreen('paused'); else skipEnding() }
      }
      return
    }
    if (screenRef.current === 'menu' && event.code === 'KeyY' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (!event.repeat && devEditing && selected && (unlocked.has(selected.fileName) || libraryRoute && campaignError)) { event.preventDefault(); editFile(selected) }
      return
    }
    if (screenRef.current !== 'playing' || event.altKey || event.ctrlKey || event.metaKey || !PLAY_KEYS.has(event.code)) return
    // Preserve keyboard activation of the playtest's Return to builder button.
    if (event.target instanceof HTMLButtonElement && event.code === 'Space') return
    event.preventDefault()
    if (event.repeat) return
    if (event.code === 'Escape') changeScreen('paused')
    else if (!frozen) {
      if (event.code === 'Space' && !keys.has(event.code)) jumpQueue.current.push(true)
      if (event.code === 'KeyE') touch.gadgetAction('interact')
      if (event.code === 'KeyF') touch.gadgetAction('use')
      if (event.code === 'KeyQ') touch.gadgetAction('shove')
      keys.press(event.code)
    }
  })
  const autosaveArea = useEffectEvent((now: number, force = false) => {
    if (!force && (now - lastAreaAutosave.current < AREA_AUTOSAVE_MS || screenRef.current !== 'playing')) return
    lastAreaAutosave.current = now; saveArea()
  })
  const pauseForDrawError = useEffectEvent(() => changeScreen('paused', 'Could not draw this frame. Resume to try again.'))
  const suspend = useEffectEvent(() => {
    keys.forget(); controller.reset(); touch.reset(); cancelJumpInput(player.current)
    jumpQueue.current = []; keyboardJump.current = false
    if (screenRef.current === 'playing' || screenRef.current === 'ending') changeScreen('paused', 'Paused while the game was out of focus.')
  })
  const reorient = useEffectEvent(() => {
    touch.reset()
    if (screenRef.current === 'playing' || screenRef.current === 'ending') changeScreen('paused', 'Paused after the screen orientation changed.')
  })
  // Read once per display frame, outside the recorded simulation inputs.
  const surveyPressure = useRef(0)
  const surveyTouch = useRef(false)
  const frameInput = useEffectEvent((now: number) => {
    surveyPressure.current = 0
    // A held frame stands still as a pause does, without covering the scene.
    if (frozen) return null
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard stays available. */ }
    const dialog = screenRef.current === 'paused' || screenRef.current === 'complete' || screenRef.current === 'menu' || devOpenRef.current
      ? controllerDialog(rootRef.current) : undefined
    const pad = controller.sample(pads, screenRef.current, now, document.hasFocus() && !document.hidden, dialog?.dataset.dialogScreen)
    if (pad.pressed.length || Math.abs(pad.move) > .1) audio.current?.unlock()
    if (controller.device !== device) {
      // Clear held fingers before this frame can combine them with a newly connected pad.
      if (controller.device) touch.reset()
      setDevice(controller.device)
    }
    if (devOpenRef.current) {
      if (pad.pause || pad.pressed.includes(1)) changeDevOpen(false)
      else if (dialog && pad.pressed.includes(0)) controlDialog(dialog, 'confirm')
      else if (dialog && pad.navigation) controlDialog(dialog, pad.navigation)
      return null
    }
    if (pad.disconnected && (screenRef.current === 'playing' || screenRef.current === 'ending')) {
      changeScreen('paused', `Controller disconnected. Reconnect, or continue with ${touchAvailable ? 'touch controls' : 'the keyboard'}.`)
      return null
    }
    if (screenRef.current === 'ending') {
      if (pad.pause) changeScreen('paused')
      else if (pad.pressed.includes(0)) skipEnding()
      return null
    }
    if (screenRef.current !== 'playing') {
      if (screenRef.current === 'building') return null
      if (dialog) {
        const control = dialogControllers.get(dialog)
        // Menu backs out of a reference or a confirmation one level at a time.
        if (pad.pause && screenRef.current === 'paused') controlDialog(dialog, 'back')
        else if (pad.pressed.includes(1) && dialog.dataset.dialogScreen === 'jumping-start-menu') onExit()
        else if (control) control(pad, now)
        else if (screenRef.current === 'menu' && pad.pressed.includes(3) && devEditing && selected) editFile(selected)
        else if (pad.pressed.includes(1)) controlDialog(dialog, 'back')
        else if (pad.pressed.includes(0)) {
          if (screenRef.current === 'menu' && selected && document.activeElement?.closest('[data-menu-item]') && !document.activeElement.classList.contains('level-file-delete')) playFile(selected)
          else controlDialog(dialog, 'confirm')
        }
        else if (pad.navigation) controlDialog(dialog, pad.navigation)
      }
      return null
    }
    if (pad.pause) { changeScreen('paused'); return null }
    const k = keys, keyboard = k.movement
    surveyPressure.current = k.has('KeyZ') || touch.zooming ? 1 : pad.zoom
    surveyTouch.current = touchAvailable && !controller.device
    return { move: keyboard || pad.move, jump: pad.jump,
      interact: k.has('KeyE') || pad.interact, use: k.has('KeyF') || pad.use, shove: k.has('KeyQ') || pad.shove,
      aimX: Math.sign(keyboard) || pad.aimX,
      aimY: Number(k.has('KeyS') || k.has('ArrowDown')) - Number(k.has('KeyW') || k.has('ArrowUp')) || pad.aimY,
      swimVertical: Number(k.has('KeyS') || k.has('ArrowDown')) - Number(k.has('KeyW') || k.has('ArrowUp')) || pad.swimVertical,
      climb: k.has('KeyW') || k.has('ArrowUp') || pad.climb,
      drop: k.has('KeyS') || k.has('ArrowDown') || k.has('KeyX') || pad.drop,
      descend: k.has('KeyS') || k.has('ArrowDown') || pad.descend, detach: k.has('KeyX') || pad.detach,
      crouch: k.crouch || pad.crouch, reach: pad.reach }
  })

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = lightingRenderer.drawingContext(canvas)
    // WebGL draws the frames it covers on its own canvas over this one; Canvas draws the rest.
    const screens = new ScreenLayer(glassRef.current!)
    const worldRenderer = new WorldRenderer(lightingRenderer, canvas, webglSetting)
    // Probes read how many frames WebGL drew and why any were left to Canvas.
    const frameWindow = window as Window & { jumpingWorldFrame?: WebGLWorldFrame; jumpingWorld3D?: WorldRenderer['world3d'] }
    if (worldRenderer.webgl) frameWindow.jumpingWorldFrame = worldRenderer.webgl
    if (worldRenderer.world3d) frameWindow.jumpingWorld3D = worldRenderer.world3d
    // The context itself is deferred until a pointer, keyboard or controller action.
    const sound = new JumpingSoundSession(gameMusicBase(), playback)
    sound.setMusicMood(screenRef.current === 'paused' ? 'paused' : 'playing')
    // Sampling the complete rig every physics tick is expensive near cave lips.
    const motion = new URLSearchParams(window.location.search).get('motionDebug') === '1'
      ? new JumpingMotionDiagnostics() : null
    const debugWindow = window as Window & { jumpingMotion?: { read: () => ReturnType<JumpingMotionDiagnostics['read']> }; jumpingRendering?: { pause: () => boolean; resume: () => void } }
    const motionView = motion ? { read: () => motion.read() } : undefined
    if (motionView) debugWindow.jumpingMotion = motionView
    // Software-rendered browser checks can pause world drawing while they advance
    // gameplay. Physics, camera and light timing continue. Pauses nest; the
    // outermost resume draws the current frame at once.
    let renderPauses = 0, skippedDt = 0
    const renderView = new URLSearchParams(window.location.search).get('renderControl') === '1'
      ? { pause: () => { renderPauses++; return true }, resume: () => { if (renderPauses && !--renderPauses) paint(0) } } : undefined
    if (renderView) debugWindow.jumpingRendering = renderView
    audio.current = sound
    sound.setMusicVolume(musicGain(musicSettingsRef.current))
    audioState.reset(player.current, run.current)
    let width = 0, height = 0, ratio = 1, frame = 0, published = 0
    const clock = new GameClock()
    const blend = renderBlendEnabled() ? new RenderBlend() : null
    let lightingStats: PerformanceSnapshot['lighting'] = null
    const gameCamera = new GameCamera()
    // Snap only the rendered camera. The screen lettering follows the same wall transform.
    const onPixelGrid = <T extends { x: number; y: number; zoom: number }>(camera: T, scale: number): T => {
      const z = camera.zoom * scale
      return { ...camera, x: snapCamera(camera.x, z), y: snapCamera(camera.y, z) }
    }
    const drawFrame = (dt = 0) => {
      if (!width || !height || screenRef.current === 'building' || screenRef.current === 'menu') return
      const level = run.current?.level ?? activeLevel.current
      const dpr = window.devicePixelRatio || 1
      // Keep each renderer's own ceiling, including the Canvas-only playground and endings.
      const canvasEnding = !!endingScene.current && level.goal?.kind !== 'bus'
      const budget = !canvasEnding && worldRenderer.drawsWebGL(run.current)
        ? artPixelRatio(width, height, dpr, adaptiveLighting.reduced)
        : crispPixelRatio(lightingPixelRatio(width, height, dpr, adaptiveLighting.reduced, usesRegionLighting(level)), dpr)
      ratio = dpr / displayPixelSize(budget, dpr, width, height, artPixelSizeRef.current)
      const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio))
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const withScreens = <T,>(draw: () => T) => screens.frame(width * ratio, height * ratio, draw)
      if (endingScene.current && run.current) {
        const world = run.current
        // The bus leaving the level is the level itself, through the camera the ending holds.
        if (level.goal?.kind === 'bus') {
          const camera = endingScene.current.camera
          lightingStats = withScreens(() => worldRenderer.render(ctx, world, lightingForLevel(level),
            { ...camera, width: canvas.width, height: canvas.height, zoom: camera.zoom * ratio }, 0))
          return
        }
        // A bus ending after another goal is its own scene, on Canvas.
        worldRenderer.showCanvas()
        drawBusEnding(ctx, endingScene.current, level, width, height, camera => {
          withScreens(() => lightingRenderer.render(ctx, world, lightingForLevel(level),
            { ...camera, width: canvas.width, height: canvas.height, zoom: camera.zoom * ratio }, 0))
        })
        return
      }
      const world = run.current ?? playgroundLightingWorld(level, player.current, playgroundEntrance.current), key = run.current ?? player.current
      // The camera and every renderer read the blended state; the exact current state is back before anything else runs.
      const draw = () => {
        const camera = gameCamera.view(width, height, player.current, level, !!run.current, dt, surveyPressure.current, surveyTouch.current)
        lastCamera.current = camera
        if (renderPauses) { skippedDt += dt; return }
        const view = onPixelGrid(camera, ratio)
        blend?.alignCamera(world, view.x - camera.x, view.y - camera.y)
        lightingStats = withScreens(() => worldRenderer.render(ctx, world, lightingForLevel(level),
          { ...view, width: canvas.width, height: canvas.height, zoom: camera.zoom * ratio, restZoom: gameCamera.restZoom * ratio }, dt + skippedDt))
        skippedDt = 0
      }
      if (blend) blend.draw(key, world, clock.steps, clock.shown, draw)
      else draw()
    }
    // Menus still poll controllers at display rate. Once the simulation and
    // camera have stopped, keep the last presented world underneath them.
    let held: { screen: Screen; dpr: number; world: Run | null } | undefined
    const invalidate = () => { held = undefined }
    const redrawEvents = new AbortController()
    const capture = { capture: true, signal: redrawEvents.signal }
    for (const event of ['webglcontextlost', 'webglcontextrestored', 'contextlost', 'contextrestored']) {
      canvas.parentElement?.addEventListener(event, invalidate, capture)
    }
    document.fonts.addEventListener('loadingdone', invalidate, capture)
    document.addEventListener('visibilitychange', invalidate, capture)
    window.addEventListener('pageshow', invalidate, capture)
    // Resize, explicit repaints and the frame loop all need the same protection.
    // A failed frame must leave the loop alive for Resume.
    const paint = (dt = 0, allowHold = false) => {
      const screen = screenRef.current
      const still = allowHold && !dt && !renderPauses && (screen === 'paused' || screen === 'complete')
      if (still && held?.screen === screen && held.world === run.current && held.dpr === window.devicePixelRatio) return true
      invalidate()
      try {
        const gpuBudget = still && worldRenderer.drawsWebGL(run.current)
        drawFrame(dt)
        // Recovery can change the budget during drawing. The next frame then
        // restores the chosen art resolution before the picture is held.
        if (still && !worldRenderer.retryingFrame(run.current) && gpuBudget === worldRenderer.drawsWebGL(run.current)) {
          held = { screen, dpr: window.devicePixelRatio, world: run.current }
        }
        return true
      }
      catch (error) {
        if (screenRef.current === 'playing' || screenRef.current === 'ending') {
          console.warn('L.A.B. frame failed', error)
          pauseForDrawError()
        }
        return false
      }
    }
    paintFrame.current = paint
    const resize = () => {
      const rect = canvas.getBoundingClientRect(); width = rect.width; height = rect.height
      if (endingScene.current?.cameraLocked) endingScene.current.camera = gameCamera.view(width, height, player.current, run.current?.level ?? activeLevel.current, !!run.current, 0)
      paint()
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.closest('.jumping-overlay')) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
    const keyup = (event: KeyboardEvent) => {
      if (event.code === 'Space' && keys.has('Space')) jumpQueue.current.push(false)
      keys.release(event.code)
    }
    // Which keys are down, whatever the screen and whichever control has focus. macOS sends no keyup for a key let
    // go while Command is down, so a shortcut's keys are never counted.
    const track = (event: KeyboardEvent) => {
      if (event.metaKey || event.key === 'Meta') keys.forgetHeld()
      else keys.track(event.code, event.type === 'keydown')
    }
    const visibility = () => { if (document.hidden) suspend() }
    // A reload or closing tab keeps the place as it stands.
    const hide = () => autosaveArea(performance.now(), true)
    window.addEventListener('keydown', track, true); window.addEventListener('keyup', track, true)
    window.addEventListener('keydown', handleKey); window.addEventListener('keyup', keyup)
    window.addEventListener('blur', suspend); document.addEventListener('visibilitychange', visibility)
    window.addEventListener('orientationchange', reorient); window.addEventListener('pagehide', hide)
    // The player and robots near the view animate every physics step. Robots
    // more than this far outside the view skip animation, which cannot change
    // their motion; one that returns resumes from rest before it can be seen.
    // (Animating once per drawn frame instead saved 3 to 5% of frame time and
    // lost continuity checked by the browser tests; see docs/jumping-animation.md.)
    const ANIMATION_MARGIN = 160
    const updateRobotAnimation = () => {
      if (!run.current) return
      const camera = lastCamera.current, right = camera.x + width / camera.zoom, bottom = camera.y + height / camera.zoom
      for (const robot of run.current.robots) {
        const actor = robot.actor
        if (!actor) continue
        const visible = actor.x > camera.x - ANIMATION_MARGIN && actor.x < right + ANIMATION_MARGIN
          && actor.y > camera.y - ANIMATION_MARGIN && actor.y - 60 < bottom + ANIMATION_MARGIN
        setAnimationCadence(actor, visible ? 'tick' : 'off')
      }
    }
    const tick = (now: number) => {
      const measuring = import.meta.env.DEV && performanceEnabled.current && !devOpenRef.current && screenRef.current === 'playing' && !document.hidden
      const started = performance.now()
      if (hitches && screenRef.current === 'playing') hitches.begin(started)
      let steps = 0
      const input = frameInput(now)
      const sampled = hitches ? performance.now() : 0
      let simulated = sampled
      const { dt, resumed } = clock.frame(now, !!input)
      if (input) {
        if (resumed) blend?.collapse()
        updateRobotAnimation()
        while (clock.takeStep(steps ? performance.now() - started : 0)) {
          steps++
          // Preserve even a complete keyboard tap between two rendered frames.
          if (jumpQueue.current.length) {
            keyboardJump.current = jumpQueue.current.shift()!
          }
          const gesture = touch.sample(now)
          const controls = { ...input, move: input.move || gesture.move,
            interact: input.interact || gesture.interact, use: input.use || gesture.use, shove: input.shove || gesture.shove,
            aimX: input.aimX || Math.sign(gesture.move), aimY: input.aimY || Number(gesture.descend) - Number(gesture.climb),
            swimVertical: input.swimVertical || Number(gesture.descend) - Number(gesture.climb),
            climb: input.climb || gesture.climb, descend: input.descend || gesture.descend,
            drop: input.drop || gesture.drop, detach: input.detach || gesture.detach, crouch: input.crouch || gesture.crouch,
            jump: input.jump || keyboardJump.current || gesture.jump,
            jumpStrength: gesture.jump ? gesture.jumpStrength : undefined }
          if (run.current) {
            if (inputRecorder.current) recordStep(inputRecorder.current, run.current, controls)
            stepRun(run.current, controls)
          }
          else {
            let activeDt = STEP
            if (playgroundEntrance.current) {
              activeDt = advanceEntranceAnimation(playgroundEntrance.current, STEP)
              if (playgroundEntrance.current.elapsed + 1e-9 >= entranceDuration(playgroundEntrance.current)) playgroundEntrance.current = null
              else activeDt = 0
            }
            if (activeDt > 1e-9) stepPlayer(player.current, controls, activeDt, terrain.current, activeLevel.current.climbables, rules.current)
          }
          const report = motion?.step(player.current, controls, STEP, (run.current?.level ?? activeLevel.current).id)
          if (report) console.warn('[Jumping motion] Repeated oscillation detected', report)
          audioState.step(player.current, run.current, STEP)
          if (run.current?.finished) { finishRun(); clock.finish(); blend?.collapse(); break }
        }
        if (hitches) simulated = performance.now()
        sound.update(audioState.drain())
      } else motion?.reset()
      // The level on screen chooses the song, from its first frame, before any input unlocks audio; a change of level
      // crossfades (docs/jumping-music.md).
      sound.setLevelMusic((run.current?.level ?? activeLevel.current).music)
      advanceEnding(dt)
      if (screenRef.current === 'ending' && endingScene.current) sound.update(audioState.ending(endingScene.current, run.current))
      const sounded = hitches ? performance.now() : 0
      autosaveArea(now)
      prepareNearby(now)
      if (adaptiveLighting && adaptiveEnabled.current && input && !document.hidden) {
        const before = adaptiveLighting.reduced, after = adaptiveLighting.observe(now)
        if (after !== before) {
          setLightingReduced(after); performanceMonitor?.reset()
          if (run.current) setWaterEffectsEnabled(run.current, !after)
        }
      } else adaptiveLighting?.suspend()
      const updated = measuring || hitches ? performance.now() : 0
      if (!paint(input ? dt : 0, true)) {
        frame = requestAnimationFrame(tick)
        return
      }
      if (hitches && input && screenRef.current === 'playing') {
        const renderer = lightingStats && 'renderer' in lightingStats ? String(lightingStats.renderer) : lightingStats?.backend ?? 'off'
        hitches.end(sampled, simulated, sounded, updated, performance.now(), player.current.x, renderer)
      }
      const warning = run.current && screenRef.current === 'playing' ? powerDownWarning(run.current) : null
      if (measuring && input && screenRef.current === 'playing') {
        const summary = performanceMonitor?.record(now, updated - started, performance.now() - updated, steps, clock.discardedMs)
        if (summary) setPerformanceSnapshot({ ...summary, width: canvas.width, height: canvas.height, scale: ratio,
          dpr: window.devicePixelRatio || 1, shadows: 'structural',
          lighting: lightingStats && { lights: lightingStats.lights, edges: lightingStats.edges, bufferBytes: lightingStats.bufferBytes, backend: lightingStats.backend } })
      } else performanceMonitor?.reset()
      if (now - published > 80) {
        const p = player.current
        const entering = run.current?.entrance || playgroundEntrance.current
        const next = { state: entering ? entering.kind === 'charging-bay' ? 'Waking up' : entering.kind === 'hatch' ? 'Climbing out of the hatch' : 'Entering the level'
          : run.current?.exit ? run.current.exit.hatch ? 'Climbing through the hatch' : 'Entering the exit' : playerState(p),
          elapsed: run.current?.elapsed ?? 0,
          ...(run.current?.level.times ? gradeClock({ times: run.current.level.times }, run.current.elapsed, run.current.failed) : { grade: 'A', remaining: 0 }),
          warning: !!warning }
        // Unchanged metrics, as while paused, must not re-render: on a slow frame those renders
        // would starve the router's transition, and a link followed from the pause screen would never open.
        setMetrics(current => current.state === next.state && current.elapsed === next.elapsed && current.grade === next.grade
          && current.remaining === next.remaining && current.warning === next.warning ? current : next)
        published = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      sound.dispose(); audio.current = null; lightingRenderer.dispose(); worldRenderer.dispose(); paintFrame.current = () => {}
      if (motionView && debugWindow.jumpingMotion === motionView) delete debugWindow.jumpingMotion
      if (renderView && debugWindow.jumpingRendering === renderView) delete debugWindow.jumpingRendering
      if (worldRenderer.webgl && frameWindow.jumpingWorldFrame === worldRenderer.webgl) delete frameWindow.jumpingWorldFrame
      if (worldRenderer.world3d && frameWindow.jumpingWorld3D === worldRenderer.world3d) delete frameWindow.jumpingWorld3D
      cancelAnimationFrame(frame); observer.disconnect(); redrawEvents.abort()
      window.removeEventListener('keydown', track, true); window.removeEventListener('keyup', track, true)
      window.removeEventListener('keydown', handleKey); window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', suspend); document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('orientationchange', reorient); window.removeEventListener('pagehide', hide)
      autosaveArea(performance.now(), true)
    }
  }, [audioState, playback, lightingRenderer, performanceMonitor, adaptiveLighting, touch, webglSetting, keys, hitches])

  return <MenuDevice device={device}><div className={`jumping-game${screen === 'playing' && !devOpen ? ' jumping-playing' : ''}`} ref={rootRef} aria-busy={busy || undefined} onPointerDownCapture={() => audio.current?.unlock()} onKeyDownCapture={() => audio.current?.unlock()}>
    <svg className="jumping-screen-glass" aria-hidden="true" ref={glassRef} preserveAspectRatio="none" />
    <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={challenge ? isHubLevel(trial) ? trial.name : `${trial.name}: reach the exit` : `${LAB_NAME} movement playground`}
      onPointerDown={event => { if (event.pointerType === 'mouse' && event.button === 0 && screenRef.current === 'playing') { touch.gadgetAction('use'); canvasRef.current?.focus() } }} />
    {screen === 'playing' && <>
      {compare3d && !devOpen && !hideCompare && !testing && <nav className="lab-3d-compare" aria-label="Renderer comparison">
        <button type="button" onClick={compareView} aria-keyshortcuts="V" title="Switch renderer (V) · Hide controls (H)">
          <span aria-live="polite">{view3d ? '3D' : 'Today'}</span> <kbd>V</kbd>
        </button>
        <button type="button" onClick={freezeFrame} aria-keyshortcuts="P" title="Hold this frame (P)">{frozen ? 'Resume' : 'Hold'} <kbd>P</kbd></button>
        <button type="button" onClick={castOnThingsSwitch} aria-keyshortcuts="K" title="Loose things shadow each other: a trial (K)">Cast on things: {castOnThings ? 'on' : 'off'} <kbd>K</kbd></button>
        <button type="button" onClick={() => visit(JUMPING_LIBRARY)}>Levels</button>
      </nav>}
      {!devOpen && <EnableSound playback={playback} target={canvasRef} />}
      {!devOpen && !connected && <JumpingTouchControls canvasRef={canvasRef} reader={touch} active available={touchAvailable}
        gadgets={!!trial.props?.some(prop => prop.gadget)}
        onTouch={() => setTouchAvailable(true)} onPause={() => changeScreen('paused')} />}
      {import.meta.env.DEV && showPerformance && !devOpen && <PerformancePanel snapshot={performanceSnapshot} />}
      {testing && <button className="jumping-builder-return" title="Return to the level editor" onClick={openBuilder}>Return to builder</button>}
      <aside className="jumping-visually-hidden" aria-label="Player status">
        {facilityWhere && <span role="status" aria-live="polite" data-testid="facility-notice">{facilityNotice}</span>}
        <span className="jumping-state">{metrics.state}</span>
        {challenge && trial.timing !== 'untimed' && <span className="jumping-grade-status">Grade {metrics.grade}{metrics.grade === 'F' ? ' · Exploration run; restart to progress.' : ` · ${Math.ceil(metrics.remaining)} seconds remaining`}</span>}
        {challenge && trial.timing !== 'untimed' && metrics.warning && <span role="alert">Power down in under {POWER_DOWN_WARNING_SECONDS} seconds.</span>}
        {challenge && trial.timing !== 'untimed' && <span role="timer" aria-label="Elapsed level time" data-testid="level-time">{formatTime(metrics.elapsed)}</span>}
      </aside>
    </>}
    {screen === 'ending' && <>
      <p className="jumping-visually-hidden" role="status" aria-live="polite" aria-label={trial.goal?.kind === 'bus' ? 'Bus departure' : 'Ending scene'}>{endingPhase}</p>
    </>}
    {preparing && <KeyboardDialog label="Preparing level" focusKey="jumping-preparing" onClose={cancelPreparation} className="jumping-overlay jumping-dialog-overlay jumping-ui">
      <div className="jumping-notice-panel">
        <header className="jumping-ui-heading jumping-brand-heading"><LabLogo /><h2>Preparing level.</h2></header>
        <div className="jumping-notice-copy"><p role="status">{preparing}</p></div>
        <div className="jumping-notice-actions"><button onClick={cancelPreparation}>Cancel</button></div>
      </div>
    </KeyboardDialog>}
    {screen === 'complete' && isHubLevel(trial) && <JumpingDoorDialog name={trial.name} door={doorTaken} testing={testing} canEdit={devEditing}
      onRetry={startChallenge} onBuilder={openBuilder} onLevels={showMenu} levelsLabel={levelsLabel} onExit={onExit} />}
    {/* Finishing the game in the facility ends on the system display, with the release certificate. */}
    {screen === 'complete' && isPuzzleLevel(trial) && gameEnding && <JumpingEndingDialog name={trial.name}
      reason={saveError ? 'Your completion is kept for this visit. Browser storage is unavailable.' : ''} progress={menuProgress}
      connected={connected} touchControls={touchAvailable} canEdit={devEditing} onReturn={leaveCourse} onBuilder={openBuilder} onExit={onExit} />}
    {screen === 'complete' && isPuzzleLevel(trial) && !gameEnding && <JumpingResultDialog level={trial} elapsed={result.elapsed} grade={result.grade} best={best}
      testing={testing} saveError={saveError} onNext={libraryRun && !testing && result.grade !== 'F' && campaignIndex >= 0 && nextFile && unlocked.has(nextFile.fileName) ? () => playFile(nextFile) : undefined}
      onRetry={startChallenge} onBuilder={openBuilder} canEdit={devEditing} onExit={onExit} onDownloadRecording={recordingDownload}
      {...facilityWhere === 'route' ? { onLevels: leaveCourse, levelsLabel: 'Return to the facility' } : { onLevels: showMenu, levelsLabel }} />}
    {!preparing && screen === 'paused' && startScreen && <JumpingStartDialog settings={settings} name={challenge ? trial.name : activeLevelName} reason={pauseReason}
      fresh={startScreen === 'fresh'} opening={levelsById.get(campaign?.start ?? '')?.name ?? 'the facility'} progress={menuProgress}
      connected={connected} touchControls={touchAvailable} canEdit={devEditing} onContinue={continueFromStart}
      onRestart={restartGame} onBuilder={openBuilder} onExit={onExit} />}
    {!preparing && screen === 'paused' && !startScreen && <JumpingPauseDialog settings={settings} name={challenge ? trial.name : activeLevelName}
      reason={[pauseReason, records.unsaved && 'Some progress is kept for this visit only.'].filter(Boolean).join(' ')}
      connected={connected} touchControls={touchAvailable} testing={testing} challenge={challenge} onResume={() => changeScreen(pauseReturn.current)}
      facility={facilityWhere ? { where: facilityWhere, onLeave: leaveCourse } : undefined} progress={menuProgress}
      onRestart={() => { resetPosition(); changeScreen('playing') }} onBuilder={openBuilder} canEdit={devEditing} onLevels={showMenu} levelsLabel={levelsLabel} onExit={onExit}
      onDownloadRecording={recordingDownload} />}
    {!preparing && !holding && screen === 'menu' && !libraryRoute && !facilityError && <GameLoading onExit={onExit}
      facility={{ connected, checkingCloud, openLibrary: import.meta.env.DEV ? () => visit(JUMPING_LIBRARY) : undefined }} />}
    {!preparing && !holding && screen === 'menu' && !libraryRoute && facilityError && <KeyboardDialog label="Facility unavailable" focusKey="jumping-facility-status"
      onClose={onExit} className="jumping-overlay jumping-dialog-overlay jumping-title-screen">
      <div className="jumping-dialog-panel jumping-pause-system jumping-start">
        <header className="jumping-dialog-heading">
          <LabLogo className="jumping-start-logo" />
          <div className="jumping-dialog-kicker"><p>{LAB_NAME}</p><span className="jumping-dialog-light" aria-hidden="true" /></div>
          <h2>The facility could not open.</h2>
          <p className="jumping-pause-reason" role="alert">{facilityError}</p>
          {catalog.errors.map(error => <p className="jumping-pause-reason" role="alert" key={error}>{error}</p>)}
        </header>
        <div className="jumping-dialog-body jumping-pause-menu">
          <nav className="jumping-dialog-actions" aria-label="Facility actions">
            {outdated && <button onClick={reloadGame}>Reload</button>}
            <button onClick={retryFacility}>Try again</button>
            {import.meta.env.DEV && <button onClick={() => visit(JUMPING_LIBRARY)}>Level library</button>}
            <button onClick={onExit}>Back to arcade</button>
          </nav>
        </div>
      </div>
    </KeyboardDialog>}
    {!preparing && screen === 'menu' && libraryRoute && <KeyboardDialog label={LAB_NAME} focusKey="jumping-menu"
      onClose={onExit} className="jumping-overlay jumping-level-screen jumping-ui">
      <div className="jumping-menu jumping-level-menu">
        <div className="jumping-menu-header">
          <div className="jumping-menu-heading jumping-brand-heading">
            <LabLogo />
          </div>
          <div className="jumping-menu-navigation"><button onClick={onExit}>Back to arcade</button>{devEditing && <button disabled={builtIn.refreshing} onClick={openBuilder}>{testing ? 'Return to builder' : 'Level studio'}</button>}
            <button onClick={() => visit(JUMPING_FACILITY)}>Facility</button></div>
          <AccountSurface />
        </div>
          {devEditing && <div className="jumping-library-bar">
            <button disabled={builtIn.busy} onClick={() => void builtIn.refresh()}>Refresh built-in levels</button>
          </div>}
          <div className="jumping-library-status">
            {campaignError && !catalog.errors.length && <p className="jumping-load-error" role="alert">{campaignError}</p>}
            {catalog.errors.map(error => <p className="jumping-load-error" role="alert" key={error}>{error}</p>)}
            {devEditing && deleteError && <p className="jumping-load-error" role="alert">{deleteError}</p>}
          </div>
          {routeNotice && <p className="jumping-route-notice" role="status">{routeNotice}</p>}
          {import.meta.env.DEV && <details className="jumping-stress-levels">
            <summary>Stress tests · Development</summary>
            {stressCatalog.errors.map(error => <p className="jumping-load-error" role="alert" key={error}>{error}</p>)}
            <div className="jumping-level-cards">{stressCatalog.files.map(file => <div key={file.fileName} className="jumping-level-tile">
              <button className="jumping-level-card" onClick={() => startStressFile(file)} aria-label={`Play ${file.level.name}`}>
                <LevelThumbnail level={file.level} /><strong>{file.level.name}</strong>
              </button>
            </div>)}</div>
          </details>}
          {!files.length && !catalog.errors.length && !builtIn.restoring && <p role="status">No levels are available.</p>}
          <div className="jumping-level-browser">
          <div className="jumping-level-cards" data-menu-grid data-controller-scroll onPointerMove={event => {
            if (event.pointerType === 'mouse') {
              const dialog = event.currentTarget.closest<HTMLElement>('.game-dialog')
              if (dialog) dialog.dataset.inputMethod = 'pointer'
            }
          }}>{sections.flatMap((section, sectionIndex) => [sectionHeading(section, sectionIndex), ...section.entries.map(file => {
            const index = tileNumbers.get(file) ?? 0
            if ('missing' in file) return <div key={file.fileName} className="jumping-level-tile jumping-missing-tile" data-menu-item onFocusCapture={() => setSelectedName(file.fileName)}>
              <div className="jumping-level-card"><MissingLevelNotice fileName={file.fileName} compact /></div>
              {devEditing && <div className="jumping-level-tile-actions"><DeleteLevelButton fileName={file.fileName} primary disabled={builtIn.busy || !builtIn.canWrite} onClick={() => void deleteFile(file)} /></div>}
            </div>
            const level = file.level
            // A broken campaign blocks play, but authors still need the edit controls to repair it.
            const playable = unlocked.has(file.fileName)
            if (!playable && !(devEditing && campaignError)) return <div key={file.fileName} className="jumping-level-tile jumping-locked-tile">
              <div className="jumping-level-card" role="img" aria-label={`Level ${index + 1}: Locked`}>
                <div className="jumping-locked-preview" aria-hidden="true"><svg viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="3"><path d="M8 17v-6a8 8 0 0 1 16 0v6" /><rect x="3" y="17" width="26" height="20" rx="2" /><path d="M16 24v6" /></svg></div>
                <strong>Level {index + 1}</strong><span className="jumping-level-progress">Locked</span>
              </div>
            </div>
            const problems = levelProblems(level), needsRepair = problems.length > 0
            const progressId = `jumping-level-progress-${index}`
            const issuesId = `jumping-level-issues-${index}`
            return <div key={file.fileName} className="jumping-level-tile" data-menu-item onFocusCapture={() => setSelectedName(file.fileName)}>
            <button className="jumping-level-card" data-menu-primary data-initial-focus={highlighted === file.fileName || undefined}
              onPointerEnter={event => {
                if (event.pointerType === 'mouse') {
                  const dialog = event.currentTarget.closest<HTMLElement>('.game-dialog')
                  if (dialog) dialog.dataset.inputMethod = 'pointer'
                  event.currentTarget.focus({ preventScroll: true })
                }
              }}
              disabled={!playable || builtIn.refreshing} aria-pressed={highlighted === file.fileName} onClick={() => playFile(file)} aria-label={`Level ${index + 1}: ${level.name}`}
              aria-describedby={[isPuzzleLevel(level) ? progressId : '', needsRepair ? issuesId : ''].filter(Boolean).join(' ') || undefined}>
              <LevelThumbnail level={level} /><strong>{level.name}</strong>
              {isPuzzleLevel(level) && <LevelProgress id={progressId} level={level} best={bestTime(level.id)} completed={completed(level.id)} />}
            </button>
            {needsRepair && <div id={issuesId} className="jumping-level-problems" role="region" aria-label={`Level issues for ${level.name}`} data-controller-scroll>
              {problems.map(problem => <p className="jumping-load-error" role="alert" key={problem}>{problem}</p>)}
            </div>}
            <div className="jumping-level-tile-actions">
              <button className="jumping-level-play" data-menu-secondary aria-label={`Play ${level.name}`} disabled={!playable || needsRepair || builtIn.refreshing} onClick={() => playFile(file)}>Play{connected && <kbd aria-hidden="true">A</kbd>}</button>
              {devEditing && <button className="jumping-level-edit" data-menu-secondary aria-label={`Edit ${level.name}`} disabled={builtIn.refreshing} onClick={() => editFile(file)}>Edit<kbd aria-hidden="true">Y</kbd></button>}
              {devEditing && <DeleteLevelButton fileName={file.fileName} disabled={builtIn.busy || !builtIn.canWrite} onClick={() => void deleteFile(file)} />}
            </div>
            </div>
          })])}</div>
          </div>
      </div>
    </KeyboardDialog>}
    {import.meta.env.DEV && devEditing && builderStarted && DevLevelBuilder && <Suspense fallback={<p role="status">Loading level studio…</p>}><DevLevelBuilder key={editorFile?.key ?? 'draft'} active={screen === 'building' && !devOpen} onPlay={testLevel} onClose={showMenu}
      levels={builtIn} initialFile={editorFile?.file} onFileChange={builderFileChanged} /></Suspense>}
    {import.meta.env.DEV && devOpen && <JumpingDevelopmentPanel onClose={() => changeDevOpen(false)}
      showPerformance={showPerformance} onPerformanceChange={changePerformance} snapshot={performanceSnapshot}
      performanceMode={performanceMode} onPerformanceModeChange={changePerformanceMode} reducedResolution={lightingReduced}
      artPixelSize={artPixelSize} onArtPixelSizeChange={cycleArtPixelSize} />}
  </div></MenuDevice>
}
