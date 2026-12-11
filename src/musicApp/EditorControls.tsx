// The music studio's controls (MusicApp.tsx and its editors), built from shadcn/ui (src/components/ui): labelled
// sliders, choices, checkboxes and the mixer's mute and solo toggles. The shadcn tokens are defined on the studio root
// (MusicApp.css), so select lists open inside it (`PortalContainer`) rather than at the end of the page.
import { useContext } from 'react'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider as SliderControl } from '@/components/ui/slider'
import { Toggle } from '@/components/ui/toggle'
import { cn } from '@/lib/utils'
import { CLIP_COLORS, PortalContainer, percent, setDraggingSlider } from './editorFormat'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/** A slider and its caption, without the row: for toolbars. `log` spreads the range evenly in ratio, for times and
 * frequencies whose small values matter. */
export function RangeControl({ label, value, min, max, step = .01, log = false, disabled, className, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; log?: boolean; disabled?: boolean; className?: string; onChange: (v: number) => void
}) {
  const position = log ? Math.log(value / min) / Math.log(max / min) : value
  const read = (v: number) => log ? min * (max / min) ** v : v
  return <SliderControl aria-label={label} className={className} disabled={disabled}
    min={log ? 0 : min} max={log ? 1 : max} step={log ? .001 : step} value={[position]}
    // A drag is one undo step (editorFormat.ts): every change made while it moves names the slider.
    onValueChange={([v]) => { setDraggingSlider(label); onChange(read(v)); setDraggingSlider(null) }} />
}

/** A labelled slider row: caption, slider, value. */
export function Slider({ label, value, min, max, step, log, format = percent, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; log?: boolean; format?: (v: number) => string; onChange: (v: number) => void
}) {
  return <div className="music-lab-slider">
    <span>{label}</span>
    <RangeControl label={label} value={value} min={min} max={max} step={step} log={log} onChange={onChange} />
    <output>{format(value)}</output>
  </div>
}

export interface PickerOption<T> { value: T; label: string }
export interface PickerGroup<T> { label: string; options: readonly PickerOption<T>[] }

/** A shadcn Select over typed values, as plain options or in labelled groups. */
export function Picker<T extends string | number>({ label, value, options, groups, disabled, className, onChange }: {
  label: string; value: T; options?: readonly PickerOption<T>[]; groups?: readonly PickerGroup<T>[]; disabled?: boolean; className?: string; onChange: (v: T) => void
}) {
  const container = useContext(PortalContainer)
  const all = [...options ?? [], ...(groups ?? []).flatMap(group => group.options)]
  const item = (option: PickerOption<T>) => <SelectItem key={String(option.value)} value={String(option.value)}>{option.label}</SelectItem>
  return <Select value={String(value)} disabled={disabled} onValueChange={v => { const found = all.find(o => String(o.value) === v); if (found) onChange(found.value) }}>
    <SelectTrigger size="sm" aria-label={label} className={cn('min-w-0 bg-background', className)}><SelectValue /></SelectTrigger>
    <SelectContent container={container}>
      {options?.map(item)}
      {groups?.map(group => <SelectGroup key={group.label}><SelectLabel>{group.label}</SelectLabel>{group.options.map(item)}</SelectGroup>)}
    </SelectContent>
  </Select>
}

/** A labelled choice row: caption, select, and an empty value cell to line up with the sliders. */
export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly PickerOption<T>[]; onChange: (v: T) => void }) {
  return <div className="music-lab-slider">
    <span>{label}</span>
    <Picker label={label} value={value} options={options} onChange={onChange} className="w-full" />
    <output />
  </div>
}

/** A checkbox and its caption; the whole label toggles it. */
export function CheckControl({ checked, onCheckedChange, className, children }: {
  checked: boolean; onCheckedChange: (checked: boolean) => void; className?: string; children: ReactNode
}) {
  return <Label className={cn('gap-2 text-sm font-normal', className)}>
    <Checkbox className="bg-background" checked={checked} onCheckedChange={value => onCheckedChange(value === true)} />
    {children}
  </Label>
}

/** A mixer toggle (mute, solo): pressed reads as on. Clicks stop here, so a track row behind it is not selected. */
export function MixToggle({ onClick, className, ...props }: ComponentProps<typeof Toggle>) {
  return <Toggle variant="outline" size="sm" className={cn('min-w-7 px-1.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground', className)}
    onClick={event => { event.stopPropagation(); onClick?.(event) }} {...props} />
}

/** A colour from the studio's palette, for a track or a clip: a swatch that opens the palette, and a way back to the
 * colour it would have without one of its own (`fallback`, named by `fallbackLabel`). */
export function ColorPicker({ label, color, own, fallbackLabel, onChange }: {
  label: string; color: string; own: boolean; fallbackLabel: string; onChange: (color: string | undefined) => void
}) {
  const container = useContext(PortalContainer)
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="outline" size="icon-sm" aria-label={label} title={label}><span className="clip-swatch" style={{ '--clip': color } as CSSProperties} /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent container={container} className="w-auto">
      <div className="clip-colors" role="group" aria-label="Colours">
        {CLIP_COLORS.map(c => <DropdownMenuItem key={c.color} className="clip-color" aria-label={c.name} title={c.name} data-current={c.color === color || undefined}
          style={{ '--clip': c.color } as CSSProperties} onSelect={() => onChange(c.color)} />)}
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => onChange(undefined)} disabled={!own}>{fallbackLabel}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
}
