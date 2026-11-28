import { Edit3, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, niceDay, query, str, useList, type Row } from '../../lib/api'
import { Confirm, Empty, Loading, Pagination, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import { label, schemas } from './schema'

export function RecordList({ resource, fixed = {}, createDefaults = {}, title, search = true, rowContent }: {
  resource: string; fixed?: Record<string, string | number | undefined>; createDefaults?: Record<string, unknown>; title?: string; search?: boolean; rowContent?: (row: Row) => ReactNode;
}) {
  const { t, openEditor, user } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [remove, setRemove] = useState<Row | null>(null)
  const cache = useQueryClient()
  const q = search ? params.get('q') ?? '' : ''
  const list = useList(query('/' + resource, { ...fixed, page, q }))
  const schema = schemas[resource]
  const add = () => openEditor({ resource, defaults: { ...fixed, ...createDefaults } })
  const searchChange = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value); else next.delete('q')
    setPage(1); setParams(next, { replace: true })
  }
  return <section className="panel record-panel">
    <div className="record-toolbar"><h2>{t(title ?? schema.plural)}</h2><div className="heading-actions">
      {search && <label className="inline-search"><Search size={16} /><input type="search" aria-label={t('Search ' + schema.plural.toLowerCase())} placeholder={t('Search') + '…'} maxLength={120} value={q} onChange={e => searchChange(e.target.value)} /></label>}
      <Button size="sm" onClick={add}><Plus size={16} /> {t('New ' + schema.singular)}</Button>
    </div></div>
    {list.isPending ? <Loading /> : list.isError ? <QueryError error={list.error} retry={() => void list.refetch()} /> : list.data.data.length ? <>
      <ul className="record-list">{list.data.data.map(row => {
        const rowName = str(row, 'title') || str(row, 'name') || schema.singular + ' #' + row.id
        const day = str(row, 'due_on') || str(row, 'entry_on') || str(row, 'occurred_on') || str(row, 'month_on')
        return <li className="record-row" key={row.id}>
          <div className="record-details">{rowContent ? rowContent(row) : <><span className="record-title">{row.color ? <i className="color-dot" style={{ background: str(row, 'color') }} /> : null}{rowName}</span><span className="record-meta">{[day && niceDay(day, user.preference?.language), row.status ? label(str(row, 'status')) : '', row.module ? label(str(row, 'module')) : '', row.kind ? label(str(row, 'kind')) : ''].filter(Boolean).join(' · ')}</span></>}</div>
          <div className="row-actions"><button className="icon-action" type="button" aria-label={t('Edit') + ' ' + rowName} onClick={() => openEditor({ resource, row })}><Edit3 size={16} /></button><button className="icon-action" type="button" aria-label={t('Delete') + ' ' + rowName} onClick={() => setRemove(row)}><Trash2 size={16} /></button></div>
        </li>
      })}</ul><Pagination result={list.data} onPage={setPage} />
    </> : <Empty title={q ? t('No matching records') : t('No records yet')} action={!q && <Button variant="outline" size="sm" onClick={add}><Plus size={15} /> {t('New ' + schema.singular)}</Button>} />}
    {remove && <Confirm title={t('Delete ' + schema.singular + '?')} description={t('This permanently removes the record and any dependent records shown in this workspace.')} close={() => setRemove(null)} action={async () => {
      await api('/' + resource + '/' + remove.id, 'DELETE')
      setPage(1); void cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' }); toast.success(t('Deleted.'))
    }} />}
  </section>
}
