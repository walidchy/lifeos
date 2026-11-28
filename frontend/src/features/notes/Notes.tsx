import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { PageHeading } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { num, str, type Row } from '../../lib/api'
import { RecordList } from '../records/RecordList'
import { RelationPicker } from '../records/RelationPicker'
import { useWorkspace } from '../workspace/context'
import { moduleKeys, recordPath } from '../workspace/navigation'

const links = [
  { field: 'course', module: 'education', resource: 'courses' },
  { field: 'project', module: 'projects', resource: 'projects' },
  { field: 'goal', module: 'goals', resource: 'goals' },
] as const

export function Notes() {
  const { user, t, openEditor } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [note, setNote] = useState<Row>()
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
    <RecordList key={Object.values(filters).join('/')} resource="notes" fixed={filters}
      createDefaults={{ tag_ids: tag ? [Number(tag)] : [] }} rowContent={row => <>
        <button className="record-title item-title" type="button" onClick={() => setNote(row)}>{str(row, 'title')}</button>
        <span className="record-meta">{['category_title', 'course_title', 'project_title', 'goal_title'].map(field => str(row, field)).filter(Boolean).join(' · ')}</span>
      </>} />
    {note && <Modal open title={str(note, 'title')} description={str(note, 'category_title') || t('Only visible to you')} onClose={() => setNote(undefined)}>
      <div className="markdown"><ReactMarkdown skipHtml disallowedElements={['img']}>{str(note, 'description')}</ReactMarkdown></div>
      {!!associations?.length && <ul className="external-links">{associations.map(link => <li key={link.field}>
        {modules.includes(link.module) ? <Link to={recordPath(link.resource, link.id)}>{link.title}</Link> : <span>{link.title}</span>}
      </li>)}</ul>}
      <div className="form-footer"><Button variant="outline" onClick={() => { setNote(undefined); openEditor({ resource: 'notes', row: note }) }}>{t('Edit note')}</Button></div>
    </Modal>}
  </>
}
