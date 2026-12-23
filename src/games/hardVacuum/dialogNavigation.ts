import type { ControllerNavigation } from './controllerInput'

export type DialogControl = HTMLButtonElement | HTMLAnchorElement | HTMLInputElement | HTMLSelectElement
// Non-button controls opt in so other dialogs keep their navigation order.
export const DIALOG_CONTROL_SELECTOR = 'button, a[data-menu-link][href], input[type="range"][data-menu-range], select[data-menu-select]'
export const isDialogControl = (element: Element | null): element is DialogControl =>
  element instanceof HTMLElement && element.matches(DIALOG_CONTROL_SELECTOR)

export function isVisibleControl(element: HTMLElement) {
  // A closed disclosure keeps its contents laid out but unfocusable: moving there would strand the selection.
  return !element.closest('[hidden], [inert], details:not([open]) > :not(summary)') && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
}
export const dialogButtons = (root: HTMLElement) => [...root.querySelectorAll<DialogControl>(DIALOG_CONTROL_SELECTOR)]
  .filter(button => !('disabled' in button && button.disabled) && button.getAttribute('aria-disabled') !== 'true' && isVisibleControl(button) && button.closest('.game-dialog') === root)
export function topDialog(root: ParentNode = document, selector = '.game-dialog') {
  const dialogs = root.querySelectorAll<HTMLElement>(selector)
  for (let i = dialogs.length - 1; i >= 0; i--) {
    if (isVisibleControl(dialogs[i])) return dialogs[i]
  }
}
export const dialogButtonKey = (button: DialogControl) => button.dataset.menuId ?? button.getAttribute('aria-label') ?? button.textContent ?? ''
export function focusDialogButton(button: DialogControl) {
  button.focus({ preventScroll: true })
  const visibleControl = button.closest('[data-menu-control]') ?? button
  visibleControl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}
export function restoreDialogSelection(root: HTMLElement, key = root.dataset.selectionKey, previous?: DialogControl | null) {
  const buttons = dialogButtons(root)
  let selected = buttons.find(button => dialogButtonKey(button) === key)
  if (!selected && previous && root.contains(previous)) {
    const all = [...root.querySelectorAll<DialogControl>(DIALOG_CONTROL_SELECTOR)], index = all.indexOf(previous)
    selected = [...all.slice(index + 1), ...all.slice(0, index)].find(button => buttons.includes(button))
  }
  selected ??= buttons.find(button => button.hasAttribute('data-initial-focus')) ?? buttons[0]
  if (selected) focusDialogButton(selected)
  return selected
}

// Equal columns can differ by a fraction of a CSS pixel. From a spanning
// button, let DOM order break that tie at every viewport width.
type Candidate = { advance: number; offset: number }
export const compareMenuPositions = (a: Candidate, b: Candidate) =>
  Math.round(a.advance - b.advance) || Math.round(a.offset - b.offset)

/** Linear menus visit every action. Explicit grids also respect their visual columns. */
export function moveDialogSelection(root: HTMLElement, direction: ControllerNavigation | 'first' | 'last' | 'next' | 'previous') {
  const all = dialogButtons(root), current = document.activeElement as DialogControl
  // Tile accessories remain reachable with Tab; directional browsing visits
  // the tiles themselves, with their primary action on the controller's A button.
  const linear = direction === 'next' || direction === 'previous'
  const buttons = linear ? all : all.filter(button => !button.hasAttribute('data-menu-secondary'))
  if (!buttons.length) return
  if (direction === 'first' || direction === 'last') { focusDialogButton(buttons[direction === 'first' ? 0 : buttons.length - 1]); return }
  if (!linear && all.includes(current) && current.hasAttribute('data-menu-secondary')) {
    const primary = current.closest('[data-menu-item]')?.querySelector<HTMLButtonElement>('[data-menu-primary]')
    if (primary && buttons.includes(primary)) { focusDialogButton(primary); return }
  }
  if (!buttons.includes(current)) { restoreDialogSelection(root); return }
  // Up/down leave a slider; left/right adjust it with the controller.
  if (current instanceof HTMLInputElement && current.type === 'range' && (direction === 'left' || direction === 'right')) {
    if (direction === 'left') current.stepDown(); else current.stepUp()
    current.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  const grid = current.closest('[data-menu-grid]')
  if (grid && root.contains(grid) && direction !== 'next' && direction !== 'previous') {
    const from = current.getBoundingClientRect(), vertical = direction === 'up' || direction === 'down'
    const sign = direction === 'up' || direction === 'left' ? -1 : 1
    // Comparison tables can have different column counts per row.
    // Go to the closest column of the very next row, even if its center
    // lies outside the usual 45° search cone.
    const rows = grid.getAttribute('data-menu-grid') === 'rows'
    const candidates = buttons.filter(button => button !== current && grid.contains(button)).map(button => {
      const to = button.getBoundingClientRect(), dx = to.x + to.width / 2 - from.x - from.width / 2, dy = to.y + to.height / 2 - from.y - from.height / 2
      return { button, advance: sign * (vertical ? dy : dx), offset: Math.abs(vertical ? dx : dy) }
    }).filter(candidate => candidate.advance > 2 && (rows ? vertical || candidate.offset < 2 : candidate.offset < candidate.advance))
      .sort((a, b) => rows ? compareMenuPositions(a, b)
        : a.advance + a.offset * 3 - b.advance - b.offset * 3)
    if (candidates[0]) { focusDialogButton(candidates[0].button); return }
  }
  const step = direction === 'up' || direction === 'left' || direction === 'previous' ? -1 : 1
  focusDialogButton(buttons[(buttons.indexOf(current) + step + buttons.length) % buttons.length])
}

export function scrollDialog(root: HTMLElement, delta: number) {
  if (!delta) return
  const nested = [...root.querySelectorAll<HTMLElement>('[data-controller-scroll]')]
  for (const element of [...nested, root]) {
    const remaining = delta > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop
    if (isVisibleControl(element) && remaining > 1) { element.scrollBy({ top: delta, behavior: 'instant' }); return }
  }
}
