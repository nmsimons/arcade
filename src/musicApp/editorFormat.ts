// Shared by the music studio's controls (EditorControls.tsx): value formats, which slider is being dragged, and where
// select lists open.
import { createContext } from 'react'

/** The studio root, where select lists open: it defines the shadcn tokens they need (MusicApp.css). */
export const PortalContainer = createContext<HTMLElement | null>(null)

/** The slider being dragged, if any: a drag is one undo step, while every other edit is its own. */
let sliderEdit: string | null = null
export const draggingSlider = () => sliderEdit
export const setDraggingSlider = (label: string | null) => { sliderEdit = label }

export const percent = (v: number) => `${Math.round(v * 100)}%`
export const seconds = (v: number) => v < .1 ? `${Math.round(v * 1000)} ms` : `${v < 1 ? v.toFixed(2) : v.toFixed(1)} s`

/** The colours a clip can be in the session grid: muted, flat tones that read under paper-coloured text. */
export const CLIP_COLORS: readonly { color: string; name: string }[] = [
  { color: '#4f6f5b', name: 'Moss' }, { color: '#7a6a3c', name: 'Olive' }, { color: '#a4573a', name: 'Rust' }, { color: '#5b6585', name: 'Slate blue' },
  { color: '#3f7a79', name: 'Teal' }, { color: '#865a72', name: 'Plum' }, { color: '#6b7a45', name: 'Fern' }, { color: '#8a6a4a', name: 'Umber' },
  { color: '#a07a3c', name: 'Ochre' }, { color: '#9c4545', name: 'Brick' }, { color: '#6a5a8f', name: 'Violet' }, { color: '#3f6f8f', name: 'Steel' },
  { color: '#2f5560', name: 'Petrol' }, { color: '#743f5a', name: 'Wine' }, { color: '#5a5f5c', name: 'Graphite' }, { color: '#303c36', name: 'Ink' },
]
/** A track's colour: its own, or one by its place. A clip without a colour of its own takes it. */
export const trackColor = (index: number, own?: string) => own ?? CLIP_COLORS[index % 8].color
