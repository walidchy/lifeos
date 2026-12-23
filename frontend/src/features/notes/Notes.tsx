import { useState } from 'react'
import { Download, Pin, PinOff } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Link, useSearchParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { PageHeading } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { api, errorText, num, saveFile, str, type Row } from '../../lib/api'
import { RecordList } from '../records/RecordList'
import { RelationPicker } from '../records/RelationPicker'
import { useWorkspace } from '../workspace/context'
import { moduleKeys, recordPath } from '../workspace/navigation'

const links = [
  { field: 'course', module: 'education', resource: 'courses' },
  { field: 'project', module: 'projects', resource: 'projects' },
  { field: 'goal', module: 'goals', resource: 'goals' },
] as const

/** The start of a note without its Markdown signs. */
const excerpt = (text: string) => text.replace(/^\s*(?:[-*]|\d+\.|#+)\s+/gm, '').replace(/[*_`>|]/g, '').replace(/\s*\n+\s*/g, ' · ').trim().slice(0, 170)

export function Notes() {
  const { user, t, openEditor } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [note, setNote] = useState<Row>()
  const [pinning, setPinning] = useState(false)
  const cache = useQueryClient()
  const modules = user.preference?.modules ?? moduleKeys
  const fields = ['category_id', 'tag_id', 'course_id', 'project_id', 'goal_id'] as const
  function value(key: typeof fields[number]) {
    const raw = params.get(key)
    return raw && /^[1-9]\d{0,17}$/.test(raw) ? raw : ''
  }
  const category = value('category_id')
  const tag = value('tag_id')
  const course = value('course_id')
  const project = value('project_id')
  const goal = value('goal_id')
  const filters = { category_id: category, tag_id: tag, course_id: course, project_id: project, goal_id: goal }
  function change(key: typeof fields[number], value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }
  const associations = note && links.flatMap(link => {
    const title = str(note, link.field + '_title')
    return title ? [{ ...link, title, id: num(note, link.field + '_id') }] : []
  })
  async function setPinned(row: Row) {
    setPinning(true)
    try {
      const result = await api<{ data: Row }>('/notes/' + row.id, 'PUT', { pinned: !row.pinned })
      setNote(current => current?.id === row.id ? result.data : current)
      await cache.invalidateQueries({ predicate: entry => String(entry.queryKey[0]).startsWith('/notes') })
    } catch (error) { toast.error(errorText(error)) } finally { setPinning(false) }
  }

  return <>
    <PageHeading title={t('Knowledge notes')} description={t('Capture ideas, reading notes, and material for your courses or projects.')} />
    <div className="filter-line section-gap">
      <RelationPicker resource="categories" module="notes" label="Filter by category" emptyLabel="All categories" value={category} change={value => change('category_id', value)} />
      <RelationPicker resource="tags" label="Filter by tag" emptyLabel="All tags" value={tag} change={value => change('tag_id', value)} />
      {modules.includes('education') && <RelationPicker resource="courses" label="Filter by course" emptyLabel="All courses" value={course} change={value => change('course_id', value)} />}
      {Object.values(filters).some(Boolean) && <Button variant="ghost" size="sm" onClick={() => {
        const next = new URLSearchParams(params)
        fields.forEach(field => next.delete(field))
        setParams(next)
      }}>{t('Clear filters')}</Button>}
    </div>
    <RecordList key={Object.values(filters).join('/')} resource="notes" cards fixed={filters}
      createDefaults={{ tag_ids: tag ? [Number(tag)] : [] }} rowContent={row => <>
        <button className="record-title item-title note-title" type="button" aria-description={row.pinned ? t('Pinned note') : undefined} onClick={() => setNote(row)}>{row.pinned ? <Pin size={14} aria-hidden="true" /> : null}{str(row, 'title')}</button>
        <p className="note-excerpt">{excerpt(str(row, 'description'))}</p>
        <span className="record-meta">{['category_title', 'course_title', 'project_title', 'goal_title'].map(field => str(row, field)).filter(Boolean).join(' · ')}</span>
      </>} />
    {note && <Modal open title={str(note, 'title')} description={str(note, 'category_title') || t('Only visible to you')} onClose={() => setNote(undefined)}>
      <div className="markdown"><ReactMarkdown skipHtml disallowedElements={['img']}>{str(note, 'description')}</ReactMarkdown></div>
      {!!associations?.length && <ul className="external-links">{associations.map(link => <li key={link.field}>
        {modules.includes(link.module) ? <Link to={recordPath(link.resource, link.id)}>{link.title}</Link> : <span>{link.title}</span>}
      </li>)}</ul>}
      <div className="form-footer">
        <Button variant="outline" busy={pinning} onClick={() => void setPinned(note)}>{note.pinned ? <PinOff size={16} /> : <Pin size={16} />}{t(note.pinned ? 'Unpin note' : 'Pin note')}</Button>
        <Button variant="outline" onClick={() => void saveFile('/notes/' + note.id + '/markdown', 'lifeos-note-' + note.id + '.md').catch(error => toast.error(errorText(error)))}><Download size={16} /> {t('Export Markdown')}</Button>
        <Button variant="outline" onClick={() => { setNote(undefined); openEditor({ resource: 'notes', row: note }) }}>{t('Edit note')}</Button>
      </div>
    </Modal>}
  </>
}
