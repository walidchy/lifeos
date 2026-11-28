import { ArrowUpRight, FileText, Moon, Search, Sun, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Loading, QueryError } from '../../components/common'
import { Modal } from '../../components/ui/dialog'
import { api, errorText, query, useData, type Row } from '../../lib/api'
import { useAppearance } from '../../lib/appearance'
import { schemas } from '../records/schema'
import { useWorkspace } from './context'
import type { NavItem } from './navigation'

type QuickItem = { resource: string; title: string; icon: LucideIcon }
type Option = { id: string; title: string; icon: LucideIcon; detail?: string; to?: string; run?: () => void }

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

export function CommandPalette({ pages, recentPages, quickItems, close }: { pages: NavItem[]; recentPages: string[]; quickItems: QuickItem[]; close: () => void }) {
  const { t, dark, toggleTheme } = useAppearance()
  const { openEditor } = useWorkspace()
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [active, setActive] = useState<string>()
  const [opening, setOpening] = useState(false)
  const trimmed = text.trim()
  const needle = normalize(text)
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(trimmed), 200)
    return () => window.clearTimeout(timer)
  }, [trimmed])
  useEffect(() => {
    if (active) document.getElementById(id + active)?.scrollIntoView({ block: 'nearest' })
  }, [id, active])

  const ready = term.length >= 2 && term === trimmed
  const matches = useData<Record<string, { id: number; title: string }[]>>(query('/search', { q: term }), ready)
  const pending = trimmed.length >= 2 && (!ready || matches.isFetching)
  const filters = (option: Option) => !needle || normalize(`${option.title} ${option.detail ?? ''}`).includes(needle)
  const actions: Option[] = quickItems.map(item => ({
    id: '-create-' + item.resource, icon: item.icon, title: t(item.title),
    run: () => { close(); openEditor({ resource: item.resource }) },
  }))
  actions.push({ id: '-theme', title: t(dark ? 'Switch to light theme' : 'Switch to dark theme'), icon: dark ? Sun : Moon, run: () => { toggleTheme(); close() } })
  const routes: Option[] = pages.map(item => ({ id: '-page-' + item.key, title: t(item.label), detail: t(item.description), icon: item.icon, to: item.to }))

  async function openRecord(resource: string, recordId: number) {
    setOpening(true)
    try {
      const result = await api<{ data: Row }>(`/${resource}/${recordId}`)
      close()
      openEditor({ resource, row: result.data })
    } catch (error) { toast.error(errorText(error)) }
    finally { setOpening(false) }
  }

  const records: Option[] = ready && !pending && !matches.isError ? Object.entries(matches.data ?? {}).flatMap(([resource, rows]) => rows.map(row => ({
    id: `-record-${resource}-${row.id}`, title: row.title, detail: t(schemas[resource]?.plural ?? resource), icon: FileText,
    ...(resource === 'projects' ? { to: '/projects/' + row.id } : { run: () => void openRecord(resource, row.id) }),
  }))) : []
  const sections = [
    { name: 'Matching records', options: records },
    { name: 'Quick actions', options: actions.filter(filters) },
    { name: 'Recently visited', options: needle ? [] : recentPages.flatMap(key => routes.filter(option => option.id === '-page-' + key)) },
    { name: 'Pages', options: routes.filter(option => filters(option) && (needle || !recentPages.some(key => option.id === '-page-' + key))) },
  ]
  const options = sections.flatMap(section => section.options)
  const selected = options.findIndex(option => option.id === active)

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || opening || !options.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const index = selected < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1) : (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      setActive(options[index].id)
    }
    if (event.key === 'Enter' && selected >= 0) {
      event.preventDefault()
      const option = options[selected]
      if (option.to) { close(); navigate(option.to) }
      else option.run?.()
    }
  }

  return <Modal open onClose={close} title={t('Search your workspace')}>
    <div className="command-palette">
      <div className="search-input"><Search size={19} aria-hidden="true" /><input autoFocus type="search" maxLength={120} placeholder={t('Search records, pages, or actions…')} aria-label={t('Search your workspace')} aria-controls={id + '-results'} aria-activedescendant={selected < 0 ? undefined : id + active} value={text} onKeyDown={keys} onChange={event => { setText(event.target.value); setActive(undefined) }} /></div>
      <div className="command-results" id={id + '-results'} aria-busy={pending || opening}>
        {pending && <Loading count={2} />}
        {ready && !pending && matches.isError && <QueryError error={matches.error} retry={() => void matches.refetch()} />}
        {!pending && !options.length && !matches.isError && <p className="command-empty muted" role="status">{t('No matching records')}</p>}
        {sections.filter(section => section.options.length).map(section => <div key={section.name} className="command-group"><h3>{t(section.name)}</h3><ul className="search-results">{section.options.map(option => {
          const content = <><option.icon size={17} aria-hidden="true" /><span>{option.title}{option.detail && <small>{option.detail}</small>}</span>{option.to && <ArrowUpRight className="command-arrow" size={15} aria-hidden="true" />}</>
          const control = { id: id + option.id, 'data-selected': active === option.id || undefined }
          return <li key={option.id}>{option.to ? <Link to={option.to} onClick={close} {...control}>{content}</Link> : <button type="button" {...control} disabled={opening} onClick={option.run}>{content}</button>}</li>
        })}</ul></div>)}
      </div>
      <p className="command-hints muted"><kbd>↑</kbd><kbd>↓</kbd> {t('Navigate')} <kbd>↵</kbd> {t('Open selected option')} <kbd>Esc</kbd> {t('Close')}</p>
    </div>
  </Modal>
}
