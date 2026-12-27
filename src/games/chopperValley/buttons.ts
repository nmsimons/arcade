// Standard Gamepad indices shared by input, prompts and the pause menu.
export const jumpButton = { index: 0, label: 'A / ×' }
export const actionButton = { index: 2, label: 'X / □', short: 'X' }
export const hoverButton = { index: 4, label: 'LB / L1', short: 'LB' }
export const powerButton = { index: 5, label: 'RB / R1' }

// Keep the left thumb on the stick while reading the chart on foot.
export const chartButton = (onFoot: boolean) => (onFoot ? hoverButton : actionButton)

// A touchscreen laptop can still have a mouse or trackpad as its primary pointer.
export function touchFirst() {
  return matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
}

export function developerKey(event: KeyboardEvent) {
  return (event.code === 'Backquote' || event.key === '`') &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    !event.repeat && !event.isComposing &&
    !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))
}
