import { ArrowDown, ArrowUp, ArrowUpRight, Trash2 } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import type { Period, Section, Selection, Story } from './schema'

export type Edit = (mutate: (draft: Story) => void) => void
export type Add = {
  section: Exclude<Section, 'cast'>
  person?: string
  day?: number
  radio?: boolean
  period?: Period
  scene?: string
  mission?: string
  heard?: string
}
export type Tools = {
  book: Story
  selected: Selection
  edit: Edit
  create: (target: Add) => void
  go: (section: Section, id: string, timeline?: string, period?: Period) => void
}

export function Field({
  label,
  value,
  set,
  limit,
  rows,
  placeholder,
  style = '',
}: {
  label: string
  value: string
  set: (text: string) => void
  limit: number
  rows?: number
  placeholder?: string
  style?: string
}) {
  const attrs = { value, 'aria-label': label, maxLength: limit, placeholder: placeholder || label }
  return (
    <label className={'bw-field ' + style}>
      <span>
        {label}
        {value.length > limit * 0.8 && (
          <small>
            {value.length} / {limit}
          </small>
        )}
      </span>
      {rows || style === 'bw-title' ? (
        <textarea
          {...attrs}
          rows={rows ?? 1}
          onChange={(e) => set(rows ? e.target.value : e.target.value.replace(/[\r\n]+/g, ' '))}
        />
      ) : (
        <input {...attrs} onChange={(e) => set(e.target.value)} />
      )}
    </label>
  )
}

export function Pick({
  inputRef,
  label,
  value,
  options,
  set,
  empty,
  disabled,
  compact,
}: {
  inputRef?: Ref<HTMLSelectElement>
  label: string
  value: string
  options: Record<string, string>
  set: (v: string) => void
  empty?: string
  disabled?: boolean
  compact?: boolean
}) {
  return (
    <label className={'bw-field' + (compact ? ' bw-compact' : '')}>
      <span>{label}</span>
      <select
        ref={inputRef}
        disabled={disabled}
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {Object.entries(options).map(([k, name]) => (
          <option key={k} value={k}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function LinkTo({
  section,
  id,
  children,
  title,
  className = '',
}: Selection & {
  children: ReactNode
  title?: string
  className?: string
}) {
  return (
    <a href={'#' + section + '/' + id} className={'bw-link ' + className} title={title}>
      {children}
      <ArrowUpRight size={14} />
    </a>
  )
}

export function IconButton({
  title,
  click,
  disabled,
  children,
}: {
  title: string
  click: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button type="button" className="bw-icon" title={title} aria-label={title} disabled={disabled} onClick={click}>
      {children}
    </button>
  )
}

export function Order({
  name,
  index,
  total,
  move,
  remove,
}: {
  name: string
  index: number
  total: number
  move: (by: number) => void
  remove?: () => void
}) {
  return (
    <span className="bw-order">
      {total > 1 && (
        <>
          <IconButton title={'Move ' + name + ' earlier'} disabled={!index} click={() => move(-1)}>
            <ArrowUp size={15} />
          </IconButton>
          <IconButton title={'Move ' + name + ' later'} disabled={index === total - 1} click={() => move(1)}>
            <ArrowDown size={15} />
          </IconButton>
        </>
      )}
      {remove && (
        <IconButton title={'Remove ' + name} click={remove}>
          <Trash2 size={14} />
        </IconButton>
      )}
    </span>
  )
}

export function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="bw-block">
      <div className="bw-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
