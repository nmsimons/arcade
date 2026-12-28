// A touchscreen laptop can still have a mouse or trackpad as its primary pointer.
export function touchFirst() {
  return matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
}
