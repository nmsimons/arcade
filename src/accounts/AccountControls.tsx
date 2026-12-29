import { ArrowUpRight, ChevronRight, FolderClock, RefreshCw, Settings, UserRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { AccountPanel, AccountPolicies, AccountSetup, AccountStatus } from './AccountPanel'
import type { Confirmation, Notice } from './AccountPanel'
import { AccountSettings, CloudHistory, CloudSessionNotice, FolderLink, SaveOptions } from './SaveOptions'
import { HARD_VACUUM_NAME, LAB_NAME } from '../branding/names'
import { configured, prepareAuth, signIn } from './auth'
import { cloudSessions } from './cloudSession'
import type { Provider } from './auth'
import { createCloudStore } from './cloudStore'
import type { CloudEntry, CloudFolder } from './cloudStore'
import { CloudAccessError, CloudBusyError, CloudChangedError, CloudConnectionError } from './errors'
import { createSync } from './sync'
import type { SyncPhase, SyncResult } from './sync'
import { currentProfile, gameStorage, subscribeGameStorage, SAVE_SLOTS, LEVELS_SLOT } from './profileStorage'
import { digest, parseWorkspace, readCurrentWorkspace, readWorkspace, replaceWorkspace, serializeWorkspace } from './data'
import { getLevelSyncActivity, setLevelSyncActivity } from './levelSaveState'
import { beginCloudCheck, cloudDownloadsAllowed, getAccountOpenRequest, getAccountSurface, hasUnsavedDraft, registerAccountSync, restartAccountGame, subscribeAccountRuntime } from './runtime'
import { disconnectCloud, enableCloud, getRemoteChange, getSession, leaveAccount, operation, subscribeSession, setLogin } from './session'
// Official provider artwork from their sign-in branding guidelines.
import googleLogo from '../assets/auth/google.png'
import microsoftLogo from '../assets/auth/microsoft.svg'
import './accounts.css'

type Screen = 'home' | 'saves' | 'settings' | 'history'
type Activity = Notice & { signIn?: Provider }
const label = (provider: Provider) => provider === 'google' ? 'Google Drive' : 'OneDrive'
const providerName = (provider: Provider) => provider === 'google' ? 'Google' : 'Microsoft'
const signInDescription = `Sync ${LAB_NAME} and ${HARD_VACUUM_NAME} with your own Google Drive or OneDrive.`
const date = (value: string) => new Date(value).toLocaleString()
const errorText = (error: unknown) => error instanceof SyntaxError
  ? 'A save file could not be read. Check that it is a valid game backup.'
  : error instanceof Error ? error.message : 'Please try again.'
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function AccountControls() {
  // Discard stale history, confirmations and links if another tab signs out.
  const change = useSyncExternalStore(subscribeSession, getRemoteChange)
  return <AccountView key={change} />
}

function AccountView() {
  const account = useSyncExternalStore(subscribeSession, getSession)
  const surface = useSyncExternalStore(subscribeAccountRuntime, getAccountSurface)
  useLayoutEffect(() => {
    // Lazy account controls can move a menu's already-focused game below the
    // viewport. Keep that selection visible after the portal is inserted.
    const menu = surface?.node.closest('.game-dialog'), focused = document.activeElement
    if (focused instanceof HTMLElement && menu?.contains(focused)) {
      focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
  }, [surface])
  const [open, setOpen] = useState(false), [screen, setScreen] = useState<Screen>('home')
  const [ready, setReady] = useState<Partial<Record<Provider, boolean>>>({})
  const [activity, setActivity] = useState<Activity>(), [notice, setNotice] = useState<Notice>()
  const retryMicrosoft = useRef(false)
  const [result, setResult] = useState<SyncResult>(), [lastSync, setLastSync] = useState('')
  const [syncProblem, setSyncProblem] = useState<'retry' | 'reconnect'>()
  const [waitingForCloud, setWaitingForCloud] = useState<string>()
  const [pendingLocal, setPendingLocal] = useState(false)
  const [cloudFolder, setCloudFolder] = useState<CloudFolder & { owner: string }>()
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const busyRef = useRef<symbol | undefined>(undefined), lifetime = useRef(0), pauseSync = useRef(false), confirming = useRef(false)
  const backupInput = useRef<HTMLInputElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const [feedback, setFeedback] = useState<Notice>()
  const [authorizing, setAuthorizing] = useState(false)
  const syncRef = useRef<{ run: (choice?: 'local' | CloudEntry, completed?: string) => Promise<SyncResult | undefined> } | null>(null)
  const login = account.login, owner = currentProfile(), busy = !!activity
  const drive = login ? label(login.identity.provider) : ''
  const connectReady = cloudSessions || login?.identity.provider !== 'google' || !!ready.google
  const folder = login && account.cloudEnabled && cloudFolder?.owner === owner ? cloudFolder : undefined

  // The dialog lives outside either menu. Only the trigger should inherit a game’s
  // theme, and a controller must never activate the game behind an open account.
  useLayoutEffect(() => {
    if (!open) return
    const menu = surface?.node.closest<HTMLElement>('.game-dialog')
    if (!menu || menu.inert) return
    menu.inert = true
    return () => { menu.inert = false }
  }, [open, surface])

  useEffect(() => {
    const lifetimeRef = lifetime
    lifetimeRef.current++
    let lastOpen = getAccountOpenRequest()
    const unsubscribe = subscribeAccountRuntime(() => {
      if (getAccountOpenRequest() !== lastOpen) {
        lastOpen = getAccountOpenRequest()
        if (getAccountSurface()) { setScreen('home'); setOpen(true) }
      }
    })
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === 'F8' && !event.repeat) {
        // Account controls belong to menus and the editor, never gameplay.
        // Native file dialogs also make their surrounding header inert.
        if (!getAccountSurface() || document.querySelector('dialog:modal, .account-overlay')) return
        event.preventDefault(); event.stopPropagation(); setScreen('home'); setOpen(true)
      }
    }
    window.addEventListener('keydown', shortcut, true)
    return () => { lifetimeRef.current++; unsubscribe(); window.removeEventListener('keydown', shortcut, true) }
  }, [])
  const needsAuth = !login || !cloudSessions && (!account.cloudEnabled || syncProblem === 'reconnect')
  useEffect(() => {
    if (!open || !needsAuth) return
    let active = true
    const load = () => {
      for (const provider of login ? [login.identity.provider] : ['google', 'microsoft'] as const) if (configured[provider]) {
        void prepareAuth(provider).then(() => { if (active) setReady(previous => ({ ...previous, [provider]: true })) }, () => {
          if (!active) return
          // A failed SDK download on the guest screen must not replace an
          // offline sign-out notice with an unrelated provider error.
          setReady(previous => ({ ...previous, [provider]: false }))
          if (login) setFeedback(previous => previous ?? { tone: 'error', title: `${providerName(provider)} sign-in could not load`, detail: 'Check your connection, then close and reopen this panel to try again.' })
        })
      }
    }
    load()
    window.addEventListener('online', load)
    return () => { active = false; window.removeEventListener('online', load) }
  }, [open, login, needsAuth])

  // Lives across routes. Upload local saves anywhere; apply incoming saves only
  // at a safe menu or on an explicit library refresh, never over active play.
  useEffect(() => {
    if (!login || !account.cloudEnabled) return
    // A game waiting to read saves, such as L.A.B.'s facility, starts once the first check settles.
    const settleFirstCheck = beginCloudCheck()
    let active = true, pending: AbortController | undefined, timer: number | undefined, lastStarted = 0
    let running: Promise<SyncResult | undefined> | undefined, manualApply: (() => boolean) | undefined, queued = false, urgent = false, retryable = false
    const store = gameStorage(owner)
    const localSnapshot = () => {
      try {
        return { saves: JSON.stringify(SAVE_SLOTS.map(key => store.getItem(key))), levels: store.getItem(LEVELS_SLOT) }
      } catch { return undefined }
    }
    let lastLocal = localSnapshot()
    const queuedDelay = () => urgent ? 700 : Math.max(700, 30000 - (Date.now() - lastStarted))
    const driveName = label(login.identity.provider)
    const progress = (phase: SyncPhase) => {
      if (!active) return
      setLevelSyncActivity(owner, phase === 'uploading' ? 'uploading' : 'checking')
      const titles = { checking: `Checking ${driveName}…`, downloading: `Loading your saves from ${driveName}…`, uploading: `Saving to ${driveName}…` }
      setActivity({ title: titles[phase], detail: 'Keep this tab open until syncing finishes.' })
    }
    const cloud = createCloudStore(login.identity.provider, rejected => login.token(rejected), fetch, folder => {
      if (active) setCloudFolder({ ...folder, owner })
    }, progress => {
      if (!active) return
      setLevelSyncActivity(owner, progress.stage === 'checking' ? 'checking' : 'uploading')
      const count = progress.total ? ` · ${progress.completed} of ${progress.total} ${progress.total === 1 ? 'file' : 'files'}` : ''
      const saving = `Saving to ${driveName}…`
      const messages = {
        checking: { title: `Checking ${driveName}…`, detail: 'Looking for newer progress.' },
        history: { title: saving, detail: `Backing up your saves${count}` },
        publishing: { title: saving, detail: `Updating game files${count}` },
        verifying: { title: `Verifying your ${driveName} saves…`, detail: 'Checking that your changes reached the cloud.' },
      }
      setActivity(messages[progress.stage])
    })
    const engine = createSync(store, cloud, progress, () => manualApply?.() || cloudDownloadsAllowed())
    const perform = async (choice?: 'local' | CloudEntry, completed?: string) => {
      if (busyRef.current) return
      queued = false; urgent = false; retryable = false
      clearTimeout(timer); lastStarted = Date.now()
      const ticket = Symbol('sync'); busyRef.current = ticket
      setLevelSyncActivity(owner, 'checking')
      let retrySoon = false
      setWaitingForCloud(undefined)
      setActivity({ title: `Connecting to ${driveName}…`, detail: 'Checking for saved progress.' })
      setFeedback(undefined)
      setSyncProblem(undefined)
      const op = operation(); pending = op.controller
      try {
        lastLocal ??= localSnapshot()
        if (!lastLocal) throw new Error('Allow site data to sync saves in this browser.')
        const task = () => choice ? engine.resolve(choice, op.controller.signal) : engine.sync(op.controller.signal)
        const next = navigator.locks ? await navigator.locks.request(`arcade-cloud:${owner}`, { signal: op.controller.signal }, task) : await task()
        if (active) {
          setResult(next); pauseSync.current = next.status === 'conflict'
          setLevelSyncActivity(owner, next.status === 'conflict' ? 'attention' : 'idle')
          if (next.status === 'conflict') {
            setScreen('home')
            setNotice(next.recovery
              ? { tone: 'warning', title: 'An interrupted upload needs recovery', detail: `Choose this device’s saves or a complete cloud version. The interrupted files will be kept in ${driveName} history.` }
              : { tone: 'warning', title: 'Which progress would you like to keep playing?', detail: 'This device and the cloud have different saves. Choose one to continue. Both versions will stay in history.' })
          } else if (next.status === 'deferred') {
            setNotice({ title: 'New cloud saves are available', detail: 'Your current game is unchanged. Load the cloud saves here to restart this game with the saved progress.' })
          } else if (next.status === 'synced') {
            const current = serializeWorkspace(await readCurrentWorkspace(store))
            const confirmed = await digest(current) === next.hash && serializeWorkspace(readWorkspace(store)) === current
            if (!active || op.controller.signal.aborted) return next
            login.recordSync?.()
            setPendingLocal(!confirmed); queued = !confirmed
            const at = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); setLastSync(at)
            setNotice({ tone: 'success', title: completed || 'Your saves are up to date', detail: `Synced with ${driveName} at ${at}.` })
          }
          return next
        }
      } catch (error) {
        if (active && !op.controller.signal.aborted) {
          if (error instanceof CloudBusyError || error instanceof CloudChangedError) {
            retrySoon = true; retryable = true; pauseSync.current = false
            setLevelSyncActivity(owner, 'waiting')
            const waiting = error instanceof CloudBusyError
            setWaitingForCloud(waiting ? 'Waiting for your other device' : `${driveName} changed during sync`)
            setNotice(waiting
              ? { title: 'Waiting for your other browser or device', detail: `It is saving to ${driveName}. We’ll try again automatically in a few seconds. You can keep playing.` }
              : { title: `${driveName} changed during sync`, detail: 'We’ll check the latest files again automatically in a few seconds. Your changes are still on this device.' })
          } else if (error instanceof CloudConnectionError || !navigator.onLine && (error instanceof TypeError || error instanceof DOMException)) {
            // A temporary outage must not require another consent popup. Keep
            // the normal poll and the online listener active until we recover.
            pauseSync.current = false
            setLevelSyncActivity(owner, 'waiting')
            setWaitingForCloud('Waiting for a connection')
            const title = navigator.onLine ? errorText(error) : 'You’re offline'
            setNotice({ tone: 'warning', title, detail: 'Progress is saved on this device. We’ll try syncing again automatically.' })
          } else {
            pauseSync.current = true
            setLevelSyncActivity(owner, 'attention')
            const reconnect = error instanceof CloudAccessError
            setSyncProblem(reconnect ? 'reconnect' : 'retry')
            setNotice({ tone: 'error', title: reconnect ? `Reconnect ${driveName} to keep syncing` : 'Your saves couldn’t sync',
              detail: reconnect ? 'Your progress is saved on this device. Confirm access to sync it again.' : `${errorText(error)} Your progress is still on this device.` })
          }
        }
      } finally {
        op.release(); settleFirstCheck()
        if (busyRef.current === ticket) { busyRef.current = undefined; if (active) setActivity(undefined) }
        // Schedule from completion: a slow sync must not immediately begin the
        // next minute's check, hiding its completion almost as soon as it appears.
        clearTimeout(timer)
        if (active && !pauseSync.current) timer = window.setTimeout(automatic, retrySoon ? 5000 : queued ? queuedDelay() : 60000)
      }
    }
    const run = (choice?: 'local' | CloudEntry, completed?: string): Promise<SyncResult | undefined> => {
      if (!running) running = perform(choice, completed).finally(() => { running = undefined })
      return running
    }
    syncRef.current = { run }
    const unregister = registerAccountSync(async () => {
      const path = window.location.pathname
      manualApply = () => window.location.pathname === path
      try {
        if (running) await running
        while (active && window.location.pathname === path) {
          const result = await run()
          if (result?.status === 'synced') return
          if (!retryable) throw new Error(result?.status === 'conflict'
            ? 'This device and the cloud have different saves. Open your account to choose which version to use. Your local files are kept.'
            : 'Cloud refresh did not finish. Your local files are kept. Open your account for details or try Refresh again.')
          await new Promise(resolve => window.setTimeout(resolve, 5000))
        }
        throw new DOMException('Refresh cancelled', 'AbortError')
      } finally { manualApply = undefined }
    })
    // Wait for consent's action() to release its activity before initial sync.
    const automatic = () => {
      clearTimeout(timer)
      if (!active || pauseSync.current) return
      if (document.visibilityState !== 'visible' || confirming.current || busyRef.current) { timer = window.setTimeout(automatic, 5000); return }
      void run()
    }
    const wake = () => { if (document.visibilityState === 'visible' && Date.now() - lastStarted > 2000) automatic() }
    const localChanged = () => {
      const current = localSnapshot()
      if (!current || current.saves === lastLocal?.saves && current.levels === lastLocal.levels) return
      if (current.levels !== lastLocal?.levels) urgent = true
      lastLocal = current; queued = true; setPendingLocal(true)
      if (!busyRef.current && !pauseSync.current) { clearTimeout(timer); timer = window.setTimeout(automatic, queuedDelay()) }
    }
    const unsubscribeStorage = subscribeGameStorage(localChanged)
    let couldApply = cloudDownloadsAllowed()
    const unsubscribeLocation = subscribeAccountRuntime(() => {
      const allowed = cloudDownloadsAllowed()
      if (allowed && !couldApply) { clearTimeout(timer); timer = window.setTimeout(automatic, 0) }
      couldApply = allowed
    })
    timer = window.setTimeout(automatic, 0)
    window.addEventListener('online', automatic)
    window.addEventListener('focus', wake); document.addEventListener('visibilitychange', wake)
    return () => {
      active = false; settleFirstCheck(); pending?.abort(); clearTimeout(timer); window.removeEventListener('online', automatic); window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); syncRef.current = null
      unregister(); unsubscribeStorage(); unsubscribeLocation()
      if (getLevelSyncActivity(owner) !== 'attention') setLevelSyncActivity(owner, 'idle')
    }
  }, [login, account.cloudEnabled, account.revision, owner])

  async function action(progress: Activity, task: () => Promise<string | void>, syncAfter = false) {
    if (busyRef.current) return
    const version = lifetime.current, ticket = Symbol('action')
    busyRef.current = ticket; setActivity(progress); setFeedback(undefined)
    let completed: string | void = undefined, succeeded = false
    try {
      completed = await task(); succeeded = true
      if (lifetime.current === version && completed) setFeedback({ tone: 'success', title: completed, detail: syncAfter ? 'Saved on this device.' : '' })
    } catch (error) {
      if (lifetime.current === version && !(error instanceof DOMException && error.name === 'AbortError')) {
        if (error instanceof CloudAccessError && account.cloudEnabled) { setSyncProblem('reconnect'); pauseSync.current = true }
        setFeedback({ tone: 'error', title: 'That didn’t finish', detail: errorText(error) })
      }
    } finally {
      if (busyRef.current === ticket) { busyRef.current = undefined; if (lifetime.current === version) setActivity(undefined) }
    }
    if (succeeded && lifetime.current === version && syncAfter) await syncRef.current?.run(undefined, completed || undefined)
    return succeeded
  }
  async function loginWith(provider: Provider) {
    const version = lifetime.current
    const detail = provider === 'microsoft'
      ? 'Finish in the popup. If you closed it, try again here.'
      : 'Finish in the popup window or cancel here to keep playing as a guest.'
    await action({ title: `Signing in with ${providerName(provider)}…`, detail, signIn: provider }, async () => {
      // MSAL can keep waiting after the window closes. Only a new player
      // action may replace an unfinished attempt. Never retry on a timer.
      const retry = provider === 'microsoft' && retryMicrosoft.current
      if (provider === 'microsoft') retryMicrosoft.current = true
      const next = await signIn(provider, retry)
      if (lifetime.current !== version) { await next.signOut(); return }
      if (provider === 'microsoft') retryMicrosoft.current = false
      resetCloudStatus(); setLogin(next); setScreen('home')
    })
  }
  function cancelSignIn() {
    // A previous popup can still respond after cancellation or a retry.
    lifetime.current++; busyRef.current = undefined; setActivity(undefined); setNotice(undefined)
  }
  function requestLogin(provider: Provider) {
    if (hasUnsavedDraft()) {
      confirm('Sign in and switch saves', 'This switches to your account’s saves and closes the current editor draft. Save your draft first, or continue to discard its unsaved changes. Saved guest files stay on this device.', () => loginWith(provider))
    } else void loginWith(provider)
  }
  function connect() {
    if (!login || busyRef.current) return
    setAuthorizing(true)
    void action({ title: `Connecting ${drive}…`, detail: `Approve access in the ${providerName(login.identity.provider)} popup. Then we’ll sync your saves automatically.` }, async () => {
      await login.authorize()
      // A newly authorized connection hasn't verified the old snapshot yet.
      resetCloudStatus(); enableCloud(); setScreen('home')
    }).finally(() => setAuthorizing(false))
  }
  function confirm(label: string, description: string, task: () => Promise<void>) {
    confirming.current = true; setConfirmation({ label, description, action: task })
  }
  function dismissConfirmation() { confirming.current = false; setConfirmation(undefined) }
  function confirmTransfer(label: string, description: string, task: () => Promise<string>) {
    const warning = hasUnsavedDraft() ? ' This closes the editor and discards unsaved changes.' : ''
    confirm(label, description + warning, async () => {
      if (await action({ title: `${label}…`, detail: 'Updating your saves on this device.' }, task, true)) restartAccountGame()
    })
  }
  async function restoreCloud(entry: CloudEntry, completed?: string) {
    const next = await syncRef.current?.run(entry, completed)
    if (next?.status === 'synced') restartAccountGame()
  }
  function resetCloudStatus() {
    pauseSync.current = false
    setCloudFolder(undefined); setPendingLocal(false); setWaitingForCloud(undefined)
    setResult(undefined); setSyncProblem(undefined); setLastSync(''); setNotice(undefined)
  }
  function disconnect() {
    void action({ title: 'Disconnecting cloud saves…', detail: 'Keeping your saves on both devices.' }, async () => {
      const closing = disconnectCloud()
      resetCloudStatus(); setScreen('home')
      await closing
      setFeedback({ title: 'Cloud saves disconnected', detail: `Your saves stay on this device and in ${drive}.` })
    })
  }
  function requestSignOut() {
    const signOut = async () => { await action({ title: 'Signing out…', detail: 'Keeping your saves on this device.' }, async () => {
      const leaving = leaveAccount()
      resetCloudStatus(); setScreen('home')
      await leaving
      return 'You’re signed out'
    }) }
    if (hasUnsavedDraft()) confirm('Sign out and close draft', 'Save your unfinished editor changes first, or continue to discard them. Saved account files stay on this device.', signOut)
    else void signOut()
  }

  function closePanel() {
    if (authorizing && login?.cancelAuthorization) { login.cancelAuthorization(); return }
    if (busy && !login) cancelSignIn()
    if (!busy || !login || account.cloudEnabled) { setFeedback(undefined); setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }
  }
  function go(next: Screen) { setFeedback(undefined); setScreen(next) }

  const defaultNotice: Notice = !login
    ? { title: 'Cloud saves', detail: signInDescription }
    : !account.cloudEnabled
      ? { title: `Save with ${drive}`, detail: `Keep your ${LAB_NAME} and ${HARD_VACUUM_NAME} progress in sync across devices.` }
      : { title: 'Ready to sync', detail: `Check ${drive} for your latest progress.` }
  const conflict = result?.status === 'conflict' && !syncProblem
  const pendingNotice: Notice | undefined = login && account.cloudEnabled && pendingLocal && !syncProblem && !conflict && !waitingForCloud && result?.status !== 'deferred'
    ? { title: 'Your latest changes are saved on this device', detail: `Waiting to sync with ${drive}. Keep this tab open until syncing finishes.` } : undefined
  const status = activity || feedback || pendingNotice || notice || defaultNotice
  const barText = activity?.title ?? (
    !login ? 'Playing as a guest · Saved on this device'
      : !account.cloudEnabled ? 'Saved on this device'
      : syncProblem ? 'Saves need attention'
      : conflict ? 'Choose which progress to use'
      : result?.status === 'deferred' ? 'New cloud saves available'
      : waitingForCloud ? `${waitingForCloud} · Retrying automatically`
      : pendingLocal ? 'Saved locally · Waiting to sync'
      : lastSync ? `Saved to ${drive} · ${lastSync}` : 'Connecting cloud saves'
  )
  const canSignIn = configured.microsoft || configured.google
  const titles = { home: login ? login.identity.name : canSignIn ? 'Play anywhere' : 'Playing as a guest', saves: 'Manage saves', settings: 'Account settings', history: 'Cloud history' }
  // Keep the sync effects mounted while playing, without rendering account UI.
  if (!surface) return null
  const compact = surface.compact
  const accountName = login?.identity.name || 'Sign in'
  const indicator = busy ? 'busy' : syncProblem || conflict ? 'attention' : !account.cloudEnabled ? 'local'
    : result?.status === 'deferred' ? 'download' : waitingForCloud || pendingLocal || !lastSync ? 'waiting' : 'synced'
  const shortSummary = {
    busy: 'Syncing…', attention: conflict ? 'Choose your saves' : 'Saves need attention',
    local: 'Saved on this device', download: 'New saves available', waiting: 'Waiting to sync', synced: `Saved to ${drive}`,
  }[indicator]
  const back = screen === 'home' ? undefined : screen === 'history'
    ? { label: 'Back to Manage saves', action: () => go('saves') }
    : { label: 'Back to cloud saves', action: () => go('home') }
  const home = screen === 'home'
  const setup = !account.cloudEnabled && (!!login || canSignIn)
  const connecting = authorizing || busy && !!login && !account.cloudEnabled
  const decision = home && (conflict || !!syncProblem)
  const bar = createPortal(
    <div className={`arcade-account-bar${compact ? ' account-compact' : ''}`}>
      <button ref={trigger} aria-keyshortcuts="F8" aria-label={accountName} aria-description={barText} aria-haspopup="dialog" title={`${accountName} · ${barText} (F8)`} onClick={() => { setScreen('home'); setOpen(true) }}>
        {!compact && <UserRound size={17} strokeWidth={2.5} aria-hidden="true" />}
        <span className="account-name">{accountName}</span>
        {compact && login && <svg className={`account-indicator is-${indicator}`} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          {indicator === 'busy' && <><circle cx="12" cy="12" r="9" opacity=".25" /><path d="M12 3a9 9 0 0 1 9 9" /></>}
          {indicator === 'synced' && <path d="m5 12 4 4L19 6" />}
          {indicator === 'attention' && <><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v4m0 4h.01" /></>}
          {indicator === 'waiting' && <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>}
          {indicator === 'download' && <path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4" />}
          {indicator === 'local' && <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M12 17v3m-4 0h8" /></>}
        </svg>}
      </button>
      {!compact && <span className="account-summary">
        <span role={open ? undefined : 'status'}>
          <span className={account.cloudEnabled ? 'account-detail' : undefined}>{barText}</span>
          {account.cloudEnabled && <span className="account-brief">{shortSummary}</span>}
        </span>
        {folder?.webUrl && <a data-menu-link href={folder.webUrl} target="_blank" rel="noopener noreferrer">Open folder <ArrowUpRight size={14} /></a>}
      </span>}
    </div>, surface.node)

  if (!open) return bar
  return <>{bar}{createPortal(
    <AccountPanel key={conflict || syncProblem ? 'decision' : 'account'} title={titles[screen]} identity={!home ? login?.identity.name : undefined}
      focusKey={`account-${screen}-${login ? account.cloudEnabled ? 'cloud' : 'local' : 'guest'}`}
      back={back} close={closePanel} locked={connecting} decision={decision}
      confirmation={confirmation} cancel={dismissConfirmation}>
      {home && setup && <AccountSetup signedIn={!!login} />}
      {(home && setup || account.cloudEnabled || activity || feedback) &&
        <AccountStatus notice={status} busy={busy} compact={!home} />}
      {!login ? <>
        <div className="account-actions account-provider-actions">
          {(['microsoft', 'google'] as const).filter(provider => configured[provider]).map(provider =>
            <button className="account-provider" key={provider} disabled={busy || !ready[provider]} onClick={() => requestLogin(provider)}>
              <img src={provider === 'google' ? googleLogo : microsoftLogo} width="20" height="20" alt="" aria-hidden="true" />
              <span>{ready[provider] === false ? `${providerName(provider)} sign-in unavailable`
                : ready[provider] ? `Sign in with ${providerName(provider)}` : `Loading ${providerName(provider)} sign-in…`}</span>
            </button>)}
        </div>
        {!canSignIn && <p className="account-note">Sign-in isn’t available here yet. Your games still save on this device.</p>}
        {setup && <p className="account-note">Guest saves stay separate. You can import them after signing in.</p>}
        <div className="account-sign-in-actions">
          <button className="account-text-button" onClick={closePanel}>{busy ? 'Cancel sign-in' : 'Keep playing as a guest'}</button>
          {activity?.signIn === 'microsoft' && <button className="account-text-button" onClick={() => {
            cancelSignIn(); requestLogin('microsoft')
          }}>Retry sign-in</button>}
        </div>
      </> : <>
        {authorizing && login.cancelAuthorization && <button className="account-text-button" onClick={login.cancelAuthorization}>Cancel connection</button>}
        {syncProblem && account.cloudEnabled && <div className="account-actions">
          <button data-initial-focus className="account-primary" disabled={busy || syncProblem === 'reconnect' && !connectReady}
            onClick={() => syncProblem === 'reconnect' ? connect() : void syncRef.current?.run()}>
            {syncProblem === 'reconnect' ? `Reconnect ${drive}` : 'Try sync again'}
          </button>
          {home && <button disabled={busy} onClick={closePanel}>Play on this device</button>}
        </div>}
        {home && <>
          {conflict ? <div className="account-conflict">
            <button data-initial-focus disabled={busy} onClick={() => confirm('Use this device', 'Continue with this device’s progress on all devices. The other versions will stay in cloud history.', async () => { await syncRef.current?.run('local') })}>
              <strong>Use this device</strong><span>Progress saved in this browser</span>
            </button>
            {result.heads.map(entry => <button key={entry.id} data-menu-id={entry.id} disabled={busy}
              onClick={() => confirm('Use cloud version', `Load the saves from ${date(entry.at)} and restart the game? We’ll back up your current progress first.`, () => restoreCloud(entry))}>
              <strong>Use cloud version</strong><span>{date(entry.at)}</span>
            </button>)}
            <button className="account-text-button" disabled={busy} onClick={closePanel}>Decide later</button>
          </div> : !syncProblem && <div className="account-actions account-main-actions">
            {!account.cloudEnabled ? <>
              <button className="account-primary" disabled={busy || !connectReady} onClick={connect}>
                {busy ? 'Connecting…' : !connectReady ? 'Loading Google sign-in…' : `Connect ${drive}`}
              </button>
              <button disabled={busy} onClick={closePanel}>Play on this device</button>
            </> : <>
              <button className="account-primary" onClick={closePanel}>{compact ? 'Keep playing' : 'Back to arcade'}</button>
              <button disabled={busy} onClick={() => void syncRef.current?.run()}><RefreshCw /> {busy ? 'Syncing…' : 'Sync now'}</button>
            </>}
          </div>}
          {result?.status === 'deferred' && !syncProblem && <button disabled={busy}
            onClick={() => confirm('Load cloud saves', 'Restart this game with the cloud saves? We’ll keep your local progress in history.', () => restoreCloud(result.heads[0]))}>Load cloud saves</button>}
          {cloudSessions && (!account.cloudEnabled || syncProblem === 'reconnect') && !authorizing
            ? <p className="account-note"><CloudSessionNotice drive={drive} /> <a data-menu-link href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy policy <ArrowUpRight /></a></p>
            : !conflict && !syncProblem && <p className="account-note">{account.cloudEnabled
              ? 'Progress saves here first. Wait for sync to finish before closing this tab.'
              : 'Cloud saves are optional. Choose Manage saves to import guest progress.'}</p>}
          {folder?.webUrl && <FolderLink href={folder.webUrl} drive={drive} />}
          <nav className="account-secondary" aria-label="Account options">
            <button disabled={connecting} onClick={() => go('saves')}><FolderClock /> Manage saves <ChevronRight /></button>
            <button disabled={connecting} onClick={() => go('settings')}><Settings /> Account settings <ChevronRight /></button>
          </nav>
        </>}
        {screen === 'saves' && <SaveOptions owner={owner} busy={busy} cloudEnabled={account.cloudEnabled}
          importGuest={() => confirmTransfer('Import guest progress', 'Replace your account’s progress with guest progress from this browser? We’ll save a recovery copy first.', async () => {
            const store = gameStorage(owner), data = await readCurrentWorkspace(store), anonymous = readWorkspace(gameStorage(''))
            if (!Object.keys(anonymous.slots).length) throw new Error('There’s no guest progress to import.')
            await replaceWorkspace(store, { ...data, slots: anonymous.slots }, serializeWorkspace(data))
            return 'Guest progress imported'
          })}
          download={() => void action({ title: 'Preparing your backup…', detail: 'Collecting your saves.' }, async () => {
            download(serializeWorkspace(await readCurrentWorkspace(gameStorage(owner))), 'bring-a-controller-backup.json')
            return 'Backup download started'
          })}
          upload={() => backupInput.current?.click()}
          recover={() => confirmTransfer('Restore local recovery copy', 'Restore the saves from before your last import or download? Your current progress will become the new recovery copy.', async () => {
            const store = gameStorage(owner), text = store.getItem('arcade.cloud.recovery.v1')
            if (!text) throw new Error('No recovery copy is available on this device.')
            await replaceWorkspace(store, parseWorkspace(text), serializeWorkspace(await readCurrentWorkspace(store)))
            return 'Recovery copy restored'
          })}
          history={() => go('history')} />}
        {screen === 'history' && <CloudHistory busy={busy} entries={result?.entries ?? []}
          current={result?.status === 'synced' && !pendingLocal && !syncProblem ? result.heads[0]?.id : undefined} restore={entry =>
          confirm('Restore cloud version', `Restore progress from ${date(entry.at)} and restart the game? We’ll back up your current progress first.`, () => restoreCloud(entry, 'Cloud version restored'))} />}
        {screen === 'settings' && <AccountSettings drive={drive} folder={folder} provider={login.identity.provider}
          renewable={!!login.connection} upgrade={cloudSessions && !login.connection && !syncProblem ? connect : undefined}
          connected={account.cloudEnabled} busy={busy} disconnect={disconnect} signOut={requestSignOut} />}
        <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
          if (file.size > 4_000_000) { setFeedback({ tone: 'error', title: 'This backup is too large', detail: 'Choose a backup smaller than 4 MB.' }); return }
          confirmTransfer('Import backup', 'Replace this account’s saves with the selected backup? We’ll save a recovery copy first.', async () => {
            const store = gameStorage(owner), before = serializeWorkspace(await readCurrentWorkspace(store)), text = await file.text()
            await replaceWorkspace(store, parseWorkspace(text), before)
            return 'Backup imported'
          })
        }} />
      </>}
      {(screen === 'settings' || !login) && <AccountPolicies />}
    </AccountPanel>, document.body)}</>
}
