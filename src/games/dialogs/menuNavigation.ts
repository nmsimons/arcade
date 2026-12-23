import { controlDialog, scrollDialog, type DialogFrame } from '../hardVacuum/controllerUi'
import type { ControllerNavigation } from '../hardVacuum/controllerInput'
import {
  dialogButtons, focusDialogButton, isDialogControl, restoreDialogSelection, type DialogControl,
} from '../hardVacuum/dialogNavigation'

type Step = -1 | 1
type Shortcut = [label: string, run: (root: HTMLElement) => void]
export interface MenuBindings {
  /** A single stack accepts either axis. Grids still use their visual columns. */
  linear?: boolean
  /** Reading panes keep focus on Back while either stick scrolls. */
  reading?: boolean
  bumpers?: [label: string, change: (step: Step, root: HTMLElement) => void]
  x?: Shortcut
  y?: Shortcut
  horizontal?: (step: Step, current: DialogControl) => boolean
}

const actions = (root: HTMLElement) => dialogButtons(root).filter(b => !b.hasAttribute('data-menu-secondary'))

export function cycleFocus(root: HTMLElement, selector: string, step: Step = 1) {
  const dialog = root.closest<HTMLElement>('.game-dialog')!
  const group = actions(dialog).filter(button => root.contains(button) && button.matches(selector))
  if (!group.length) return
  const index = group.indexOf(document.activeElement as DialogControl)
  const next = index < 0 ? (step > 0 ? 0 : group.length - 1) : (index + step + group.length) % group.length
  focusDialogButton(group[next])
  return group[next]
}

// Give shortcuts the same return point as opening a panel with A.
export const openPanel = (selector: string) => (root: HTMLElement) => cycleFocus(root, selector)?.click()

export function cycleTab(step: Step, root: HTMLElement, from?: DialogControl) {
  const tabs = actions(root).filter(button => button.closest('[data-pad-tabs]'))
  const current = from ? tabs.indexOf(from) : tabs.findIndex(button => button.getAttribute('aria-pressed') === 'true')
  if (current < 0) return
  const tab = tabs[(current + step + tabs.length) % tabs.length]
  // The job board remembers a selection on each page. Don't overwrite it
  // with a different tab's label while leaving that page.
  if (tab.closest('[data-pad-tabs="topics"]')) focusDialogButton(tab)
  tab.click()
}

// Work in document order vertically even when a fixed footer covers the
// next row. Horizontally use the actual layout, including wrapped presets
// and the single-column versions of the order cards and logbook.
function positions(root: HTMLElement, buttons: DialogControl[]) {
  const pane = root.querySelector<HTMLElement>('[data-controller-scroll]')
  return buttons.map(button => {
    const rect = button.getBoundingClientRect()
    const offset = !pane ? 0 : pane.contains(button) ? pane.scrollTop :
      pane.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING ? pane.scrollHeight - pane.clientHeight : 0
    return { button, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 + offset,
      w: rect.width, h: rect.height, column: button.closest('[data-pad-column]') }
  })
}

function move(root: HTMLElement, direction: ControllerNavigation, bindings: MenuBindings) {
  const current = document.activeElement
  const vertical = direction === 'up' || direction === 'down'
  const step = direction === 'up' || direction === 'left' ? -1 : 1
  // A tab row is a single vertical stop. Return to the open page even
  // when a wide card happens to be centred under a different tab.
  const buttons = actions(root).filter(button => !vertical || button === current ||
    !button.closest('[data-pad-tabs]') || button.getAttribute('aria-pressed') === 'true')
  if (!isDialogControl(current) || !buttons.includes(current)) return restoreDialogSelection(root, '')
  if (!inView(root, current)) {
    // A stick scroll can leave focus in a different part of the list.
    // Rejoin at the visible edge instead of jumping back to the old row.
    const visible = buttons.filter(button => inView(root, button) &&
      button.closest('[data-controller-scroll]') === current.closest('[data-controller-scroll]'))
    if (visible.length) return focusDialogButton(visible[step > 0 ? 0 : visible.length - 1])
  }
  const topics = root.querySelector('[data-pad-tabs="topics"]')
  if (vertical && topics) {
    if (!topics.contains(current)) return cycleFocus(root, '[data-slot="topic"][aria-pressed="true"]')
    const table = root.querySelector<HTMLElement>('[data-controller-scroll]')!
    if (step > 0 || table.scrollTop > 0) return scrollDialog(root, step * 72)
  }
  if (!vertical) {
    if (current.closest('[data-pad-tabs]')) return cycleTab(step, root, current)
    if (bindings.horizontal?.(step, current)) return
    if (current instanceof HTMLInputElement) return controlDialog(root, direction)
  }
  const items = positions(root, buttons)
  const from = items[buttons.indexOf(current)]
  const candidates = items.flatMap(to => {
    const dx = to.x - from.x, dy = to.y - from.y
    const across = from.column && to.column && from.column !== to.column &&
      Math.abs(dx) >= (from.w + to.w) / 2 && from.column.getBoundingClientRect().top === to.column.getBoundingClientRect().top
    if (vertical) {
      if (across || step * dy < (from.h + to.h) / 2 - 1) return []
      return [{ to, advance: Math.abs(dy) - to.h / 2, offset: Math.abs(dx) }]
    }
    if (step * dx < (from.w + to.w) / 2 - 1 || (!across && Math.abs(dy) >= (from.h + to.h) / 2)) return []
    return [{ to, advance: across ? Math.abs(dy) + 1 : 0, offset: Math.abs(dx) }]
  })
  const next = candidates.sort((a, b) => a.advance - b.advance || a.offset - b.offset)[0]
  if (next) focusDialogButton(next.to.button)
  else if (vertical || buttons.length === 2) {
    // Preserve wraparound on lists and let either axis operate a two-way prompt.
    const i = buttons.indexOf(current)
    focusDialogButton(buttons[(i + step + buttons.length) % buttons.length])
  }
}

function inView(root: HTMLElement, button: DialogControl) {
  const rect = button.getBoundingClientRect()
  const clip = (button.closest('[data-controller-scroll], [data-pad-viewport]') ?? root).getBoundingClientRect()
  const visible = Math.min(rect.bottom, clip.bottom, innerHeight) - Math.max(rect.top, clip.top, 0)
  return visible >= Math.min(rect.height, clip.height, innerHeight) * .75
}

export function handleMenu(root: HTMLElement, { pressed, navigation }: DialogFrame,
  bindings: MenuBindings, delta: number) {
  if (!pressed.length && !navigation && !delta) return
  if (root.dataset.inputMethod !== 'controller') root.dataset.inputMethod = 'controller'
  const down = (i: number) => pressed.includes(i)
  if (down(1)) return controlDialog(root, 'back')
  if (down(0)) {
    const current = document.activeElement
    // After reading with the right stick, reveal the highlighted choice
    // before an unseen press can accept a job, pay or start over.
    if (isDialogControl(current) && root.contains(current) && !inView(root, current)) return focusDialogButton(current)
    if (isDialogControl(current) && current.closest('[data-pad-tabs]') &&
        current.getAttribute('aria-pressed') === 'true') {
      return cycleFocus(root, '[data-pad-entry]') ?? move(root, 'down', bindings)
    }
    if (current instanceof HTMLInputElement && current.type === 'range') return move(root, 'down', bindings)
    return controlDialog(root, 'confirm')
  }
  if (down(4) !== down(5) && bindings.bumpers) return bindings.bumpers[1](down(4) ? -1 : 1, root)
  if (down(2) && bindings.x) return bindings.x[1](root)
  if (down(3) && bindings.y) return bindings.y[1](root)
  if (navigation && bindings.reading) {
    return scrollDialog(root, navigation === 'up' || navigation === 'left' ? -68 : 68)
  }
  if (navigation) return bindings.linear ? controlDialog(root, navigation) : move(root, navigation, bindings)
  if (down(6) !== down(7)) {
    const pane = root.querySelector<HTMLElement>('[data-controller-scroll]') ?? root
    return scrollDialog(root, (down(6) ? -1 : 1) * pane.clientHeight * .8)
  }
  if (delta) scrollDialog(root, delta)
}
