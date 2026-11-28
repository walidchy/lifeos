import { useEffect, useId, useState, type ComponentProps } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { query, str, useList } from '../../lib/api'
import { useWorkspace } from '../workspace/context'

type PickerProps = {
  resource: string; label: string; module?: string; exclude?: number; required?: boolean;
  input?: ComponentProps<'select'>; onEmpty?: () => void; emptyLabel?: string;
} & ({ multiple?: false; value: string; change: (value: string) => void } | { multiple: true; value: number[]; change: (value: number[]) => void })

export function RelationPicker(props: PickerProps) {
  const { resource, label, module, exclude, required, input, onEmpty, emptyLabel } = props
  const { t } = useWorkspace()
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const ids = props.multiple ? props.value.join(',') : props.value
  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(text.trim()); setPage(1) }, 180)
    return () => window.clearTimeout(timer)
  }, [text])
  const base = { options: 1, module, exclude }
  const path = '/' + resource
  const options = useList(query(path, { ...base, q: term, page, limit: 12 }))
  const selected = useList(query(path, { options: 1, module, limit: 25, ids }), ids !== '')
  const records = new Map((options.data?.data ?? []).map(row => [row.id, row]))
  const selectedIds = ids ? ids.split(',').map(Number) : []
  for (const row of selected.data?.data ?? []) records.set(row.id, row)
  for (const selectedId of selectedIds) if (!records.has(selectedId)) records.set(selectedId, { id: selectedId })
  const lastPage = options.data?.meta?.last_page ?? options.data?.last_page ?? 1

  return <div className="relation-picker">
    {props.multiple ? <div className="toggle-row" id={input?.id} role="group" aria-describedby={input?.['aria-describedby']} aria-label={t(label)}>{[...records.values()].map(row => {
      const ids = props.value
      const active = ids.includes(row.id)
      return <button type="button" className="chip" key={row.id} aria-pressed={active} disabled={!active && ids.length >= 25} onClick={() => {
        props.change(active ? ids.filter(value => value !== row.id) : [...ids, row.id])
      }}>{str(row, 'name') || '#' + row.id}</button>
    })}</div> : <select {...input} id={input?.id ?? id} aria-label={input?.['aria-label'] ?? t(label)} value={props.value} onChange={event => props.change(event.target.value)}>
      <option value="">{t(emptyLabel ?? (required ? 'Select…' : 'None'))}</option>
      {[...records.values()].map(row => <option key={row.id} value={row.id}>{str(row, 'title') || str(row, 'name') || '#' + row.id}{row.currency ? ' · ' + row.currency : ''}</option>)}
    </select>}
    <button className="text-link relation-search-toggle" type="button" aria-expanded={expanded} aria-controls={id + '-search'} onClick={() => setExpanded(!expanded)}>{t('Search options')}</button>
    {expanded && <div id={id + '-search'} className="relation-search">
      <input type="search" aria-label={t('Search options') + ' · ' + t(label)} placeholder={t('Search')} value={text} maxLength={120} onChange={event => setText(event.target.value)} />
      <button type="button" className="icon-action" aria-label={t('Previous page')} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
      <button type="button" className="icon-action" aria-label={t('Next page')} disabled={options.isFetching || page >= lastPage} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
      {options.data && <span className="muted small" aria-live="polite">{page} / {lastPage}</span>}
    </div>}
    {options.isFetching && <span className="muted small" role="status">{t('Loading options…')}</span>}
    {options.isError && <button className="text-link" type="button" onClick={() => void options.refetch()}>{t('Could not load options. Try again.')}</button>}
    {expanded && options.isSuccess && !options.data.data.length && <span className="muted small">{t('No matching records')}</span>}
    {onEmpty && !term && options.isSuccess && !options.data.data.length && <button className="text-link" type="button" onClick={onEmpty}>{t('Create an account first')}</button>}
  </div>
}
