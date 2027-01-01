import { BEST_TIME_KEY, saveBest } from './challenge.ts'
import { COMPLETION_KEY, doorPassKey, saveCompleted } from './completion.ts'
import { isTrialRecord, TRIALS_KEY } from './trials.ts'

type Store = Pick<Storage, 'getItem' | 'setItem'>
type Listener = () => void

function decode(text: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text ?? '{}')
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch { /* An unreadable slot has no records. */ }
  return {}
}

/** Each snapshot owns its decoded records. A pending personal best can only improve a saved time. */
function records(bests: Record<string, unknown>, completed: Record<string, unknown>, trials: Record<string, unknown>,
  unsavedTimes: ReadonlyMap<string, number>, unsavedPasses: ReadonlySet<string>) {
  const best = (id: string) => {
    const time = bests[id], pending = unsavedTimes.get(id)
    return typeof time === 'number' && Number.isFinite(time) ? Math.min(time, pending ?? Infinity) : pending ?? null
  }
  return {
    best,
    unsaved: unsavedTimes.size > 0 || unsavedPasses.size > 0,
    // As in readCompleted, older saves may only have times. Timed doors still check the grade.
    completed: (id: string) => unsavedPasses.has(id) || completed[id] === true || best(id) !== null,
    trials: (id: string) => isTrialRecord(trials[id]) ? trials[id] : null,
  }
}

/**
 * The router, live hub and React menus read the same snapshot, including on the tick a course finishes.
 * Keep only failed writes in memory so another tab can still update or clear persisted records.
 */
export function createCourseRecords(storage: Store, subscribeStorage: (listener: Listener) => () => void) {
  let pendingTimes = new Map<string, number>(), pendingPasses = new Set<string>()
  let writing = false
  const listeners = new Set<Listener>()
  const read = (key: string) => { try { return storage.getItem(key) } catch { return null } }
  function slot(key: string) {
    let previous: string | null | undefined, value: Record<string, unknown> = {}
    return () => {
      const text = read(key)
      if (text !== previous) { previous = text; value = decode(text) }
      return value
    }
  }
  const bests = slot(BEST_TIME_KEY), completions = slot(COMPLETION_KEY), log = slot(TRIALS_KEY)
  type Slot = ReturnType<typeof bests>
  let cached: { times: Slot; passes: Slot; attempts: Slot; value: ReturnType<typeof records> } | undefined
  function snapshot() {
    const times = bests(), passes = completions(), attempts = log()
    if (!cached || cached.times !== times || cached.passes !== passes || cached.attempts !== attempts) {
      cached = { times, passes, attempts, value: records(times, passes, attempts, pendingTimes, pendingPasses) }
    }
    return cached.value
  }
  function publish() {
    cached = undefined
    for (const listener of listeners) listener()
  }
  function subscribe(listener: Listener) {
    listeners.add(listener)
    // gameStorage notifies synchronously for each key. Publish the combined result once.
    const stop = subscribeStorage(() => { if (!writing) listener() })
    return () => { listeners.delete(listener); stop() }
  }
  function finish(id: string, passed: boolean, time: number | null, usedExitDoor = false) {
    // Retry unsaved progress on the next finish. Never replay a trial or mutate an older snapshot.
    const passes = new Set(pendingPasses), times = new Map(pendingTimes)
    if (passed) passes.add(id)
    if (passed && usedExitDoor) passes.add(doorPassKey(id))
    if (time !== null) times.set(id, Math.min(time, snapshot().best(id) ?? Infinity))
    writing = true
    try {
      for (const course of passes) {
        try { saveCompleted(storage, course); passes.delete(course) } catch { /* Keep for this visit. */ }
      }
      for (const [course, best] of times) {
        try { saveBest(storage, best, course); times.delete(course) } catch { /* Keep for this visit. */ }
      }
      pendingPasses = passes
      pendingTimes = times
    } finally {
      writing = false
      publish()
    }
    return !passes.has(id) && !times.has(id) && (!usedExitDoor || !passes.has(doorPassKey(id)))
  }
  function reset() {
    pendingTimes = new Map(); pendingPasses = new Set()
    publish()
  }
  return { snapshot, subscribe, finish, reset }
}
