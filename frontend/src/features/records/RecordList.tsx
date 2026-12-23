import { ArrowDownUp, Edit3, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, niceDay, query, str, useList, type Row } from '../../lib/api'
import { Confirm, Empty, Loading, Pagination, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import { label, schemas } from './schema'

export function RecordList({ resource, fixed = {}, createDefaults = {}, title, search = true, rowContent, cards = false, className = '' }: {
  resource: string; fixed?: Record<string, string | number | undefined>; createDefaults?: Record<string, unknown>; title?: string; search?: boolean; rowContent?: (row: Row) => ReactNode; cards?: boolean; className?: string;
}) {
  const { t, openEditor, user } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [remove, setRemove] = useState<Row | null>(null)
  const cache = useQueryClient()
  const q = search ? params.get('q') ?? '' : ''
  const orders = [['', 'Default order'], ['newest', 'Newest first'], ['oldest', 'Oldest first'], ...(resource === 'budgets' ? [] : [['name', 'Name A–Z']])]
  const sort = orders.some(([value]) => value === params.get('sort')) ? params.get('sort') ?? '' : ''
  const list = useList(query('/' + resource, { ...fixed, page, q, sort: sort || undefined }))
  const schema = schemas[resource]
  const add = () => openEditor({ resource, defaults: { ...fixed, ...createDefaults } })
  const updateFilter = (key: 'q' | 'sort', value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setPage(1); setParams(next, { replace: true })
  }
  return <section className={`panel record-panel ${className}`.trim()}>
    <div className="record-toolbar"><h2>{t(title ?? schema.plural)}</h2><div className="heading-actions">
      {search && <label className="inline-search"><Search size={16} /><input type="search" aria-label={t('Search ' + schema.plural.toLowerCase())} placeholder={t('Search') + '…'} maxLength={120} value={q} onChange={event => updateFilter('q', event.target.value)} /></label>}
      <label className="record-sort"><ArrowDownUp size={14} aria-hidden="true" /><select aria-label={t('Sort records')} value={sort} onChange={event => updateFilter('sort', event.target.value)}>{orders.map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}</select></label>
      <Button size="sm" onClick={add}><Plus size={16} /> {t('New ' + schema.singular)}</Button>
    </div></div>
    {list.isPending ? <Loading /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <>
      <ul className={'record-list' + (cards ? ' record-cards' : '')}>{list.data.data.map(row => {
        const rowName = str(row, 'title') || str(row, 'name') || str(row, 'category_title') || t(schema.singular) + ' #' + row.id
        const day = str(row, 'due_on') || str(row, 'entry_on') || str(row, 'occurred_on') || str(row, 'month_on')
        return <li className="record-row" key={row.id}>
          <div className="record-details">{rowContent ? rowContent(row) : <><span className="record-title">{row.color ? <i className="color-dot" style={{ background: str(row, 'color') }} /> : null}{rowName}</span><span className="record-meta">{[day && niceDay(day, user.preference?.language), ...['status', 'module', 'kind'].map(field => row[field] ? t(label(str(row, field))) : '')].filter(Boolean).join(' · ')}</span></>}</div>
          <div className="row-actions"><button className="icon-action" type="button" aria-label={t('Edit') + ' ' + rowName} onClick={() => openEditor({ resource, row })}><Edit3 size={16} /></button><button className="icon-action" type="button" aria-label={t('Delete') + ' ' + rowName} onClick={() => setRemove(row)}><Trash2 size={16} /></button></div>
        </li>
      })}</ul><Pagination result={list.data} onPage={setPage} />
    </> : <Empty title={q ? t('No matching records') : t('No records yet')} action={q ? <Button variant="outline" size="sm" onClick={() => updateFilter('q', '')}>{t('Clear search')}</Button> : <Button variant="outline" size="sm" onClick={add}><Plus size={15} /> {t('New ' + schema.singular)}</Button>} />}
    {remove && <Confirm title={t('Delete ' + schema.singular + '?')} description={t('Permanently remove “{name}” and any records that depend on it?').replace('{name}', str(remove, 'title') || str(remove, 'name') || str(remove, 'category_title') || t(schema.singular) + ' #' + remove.id)} close={() => setRemove(null)} action={async () => {
      await api('/' + resource + '/' + remove.id, 'DELETE')
      setPage(1); void cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' }); toast.success(t('Deleted.'))
    }} />}
  </section>
}
