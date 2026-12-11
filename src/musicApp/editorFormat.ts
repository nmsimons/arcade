// Shared by the music studio's controls (EditorControls.tsx): value formats, and which slider is being dragged.

/** The slider being dragged, if any: a drag is one undo step, while every other edit is its own. */
let sliderEdit: string | null = null
export const draggingSlider = () => sliderEdit
export const setDraggingSlider = (label: string | null) => { sliderEdit = label }

export const percent = (v: number) => `${Math.round(v * 100)}%`
export const seconds = (v: number) => v < .1 ? `${Math.round(v * 1000)} ms` : `${v < 1 ? v.toFixed(2) : v.toFixed(1)} s`
