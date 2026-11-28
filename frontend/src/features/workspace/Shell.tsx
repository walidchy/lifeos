import { Bell, CalendarDays, ChevronDown, ChevronsUpDown, ClipboardList, Command, FileText, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, Wallet, X, CircleCheck, LogOut, UserRound } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorText, query, useData, type Row, type User } from '../../lib/api'
import { Brand, Empty, Loading, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import type { EditorSpec } from '../records/RecordEditor'
import { schemas } from '../records/schema'
import { useWorkspace, WorkspaceContext } from './context'
import { moduleKeys, nav, searchLinks, settings } from './navigation'
import { useAppearance } from '../../lib/appearance'

const RecordEditor = lazy(() => import('../records/RecordEditor').then(module => ({ default: module.RecordEditor })))

export function Shell({ user }: { user: User }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('lifeos.sidebar') === 'collapsed')
  const [mobile, setMobile] = useState(false)
  const { dark, toggleTheme, t } = useAppearance()
  const [searchOpen, setSearchOpen] = useState(false)
  const [quick, setQuick] = useState(false)
  const [account, setAccount] = useState(false)
  const [editor, setEditor] = useState<EditorSpec | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const name = user.preference?.preferred_name || user.name
  const enabled = user.preference?.modules ?? moduleKeys
  const mainNav = nav.filter(item => !moduleKeys.includes(item.key) || enabled.includes(item.key))
  const overviewNav = mainNav.filter(item => item.overview)
  const workspaceNav = mainNav.filter(item => !item.overview)
  const current = [...nav, settings].find(item => location.pathname.startsWith(item.to))
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const menuClose = useRef<HTMLButtonElement>(null)
  const closeMobile = useCallback(() => {
    setMobile(false)
    requestAnimationFrame(() => menuTrigger.current?.focus())
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (!mobile && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(open => !open) }
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [mobile])
  useEffect(() => {
    if (!mobile) return
    menuClose.current?.focus()
    const narrow = window.matchMedia('(max-width: 820px)')
    const resize = (event: MediaQueryListEvent) => { if (!event.matches) setMobile(false) }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobile()
    }
    narrow.addEventListener('change', resize)
    document.addEventListener('keydown', escape)
    return () => { narrow.removeEventListener('change', resize); document.removeEventListener('keydown', escape) }
  }, [mobile, closeMobile])
  const openEditor = (spec: EditorSpec) => { setEditor(spec); setQuick(false) }
  const avatar = name.split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase()
  const quickItems = [
    { icon: ClipboardList, title: 'New task', module: 'tasks', resource: 'tasks' },
    { icon: CalendarDays, title: 'New event', module: 'calendar', resource: 'events' },
    { icon: CircleCheck, title: 'New habit', module: 'habits', resource: 'habits' },
    { icon: Wallet, title: 'Add expense', module: 'finance', resource: 'transactions' },
  ].filter(item => enabled.includes(item.module)).concat({ icon: FileText, title: 'New note', module: 'notes', resource: 'notes' })
  const signOut = async () => {
    try { await api('/auth/logout', 'POST'); cache.clear(); cache.setQueryData(['/me'], null); navigate('/login', { replace: true }) }
    catch (error) { toast.error(errorText(error)) }
  }
  const navLink = (item: typeof settings) => <NavLink key={item.key} to={item.to} aria-label={t(item.label)} title={collapsed ? t(item.label) : undefined} onClick={() => setMobile(false)} className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}><item.icon size={18} strokeWidth={1.8} /><span>{t(item.label)}</span></NavLink>
  return <WorkspaceContext.Provider value={{ user, t, openEditor }}>
    <div className={'workspace' + (collapsed ? ' collapsed' : '')}>
      <a className="skip-link" href="#main-content" tabIndex={mobile ? -1 : undefined}>{t('Skip to content')}</a>
      {mobile && <button type="button" className="mobile-backdrop" tabIndex={-1} aria-hidden="true" onClick={closeMobile} />}
      <aside id="workspace-sidebar" className={'sidebar' + (mobile ? ' is-open' : '')} role={mobile ? 'dialog' : undefined} aria-modal={mobile || undefined} aria-label={mobile ? t('Workspace') : undefined}>
        <div className="sidebar-brand"><Link to="/dashboard" onClick={() => setMobile(false)} aria-label={'LifeOS · ' + t('Dashboard')}><Brand /></Link><button className="icon-action collapse-trigger" type="button" aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')} onClick={() => setCollapsed(value => { localStorage.setItem('lifeos.sidebar', value ? 'expanded' : 'collapsed'); return !value })}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button><button ref={menuClose} className="icon-action mobile-close" type="button" aria-label={t('Close menu')} onClick={closeMobile}><X size={20} /></button></div>
        <div className="workspace-id"><span className="workspace-letter">{avatar.charAt(0)}</span><span><strong>{t('My workspace')}</strong><small>{t('Your personal workspace')}</small></span></div>
        <nav className="main-nav" aria-label={t('Workspace')}><div className="nav-caption">{t('Overview')}</div>{overviewNav.map(navLink)}{!!workspaceNav.length && <><div className="nav-caption second">{t('Workspace')}</div>{workspaceNav.map(navLink)}</>}</nav>
        <div className="sidebar-bottom">
          {navLink(settings)}
          <div className="user-menu-wrap">
            <button className="user-menu" type="button" onClick={() => setAccount(!account)} aria-expanded={account} aria-label={t('Account menu')}><span className="avatar">{avatar}</span><span className="user-label"><strong>{name}</strong><small>{user.email}</small></span><ChevronsUpDown className="user-chevron" size={15} /></button>
            {account && <div className="dropdown user-dropdown"><Link to="/profile" onClick={() => { setAccount(false); setMobile(false) }}><UserRound size={16} /> {t('Profile')}</Link><button type="button" onClick={signOut}><LogOut size={16} /> {t('Sign out')}</button></div>}
          </div>
        </div>
      </aside>
      <div className="workspace-main" inert={mobile}>
        <header className="topbar">
          <div className="topbar-left"><button ref={menuTrigger} className="icon-action mobile-trigger" type="button" aria-label={t('Open menu')} aria-controls="workspace-sidebar" aria-expanded={mobile} onClick={() => setMobile(true)}><Menu size={22} /></button><span className="breadcrumb"><span>{t('My workspace')}</span><span className="breadcrumb-slash">/</span><strong>{t(current?.label ?? (location.pathname === '/profile' ? 'Profile' : 'Notifications'))}</strong></span></div>
          <div className="topbar-actions">
            <button className="search-trigger" type="button" onClick={() => setSearchOpen(true)} aria-label={t('Search')}><Search size={16} /><span>{t('Search anything…')}</span><kbd><Command size={11} /> K</kbd></button>
            <button type="button" className="icon-action theme-trigger" onClick={toggleTheme} aria-label={t(dark ? 'Light mode' : 'Dark mode')}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
            <Link to="/notifications" className="icon-action bell" aria-label={t('Notifications')}><Bell size={19} /></Link>
            <div className="quick-wrap">
              <Button type="button" onClick={() => setQuick(!quick)} aria-expanded={quick} aria-label={t('Quick create')} className="quick-button"><Plus size={17} /><span>{t('Quick create')}</span><ChevronDown size={14} className="quick-chevron" /></Button>
              {quick && <><button className="menu-backdrop" type="button" aria-label={t('Close quick create')} onClick={() => setQuick(false)} /><div className="dropdown quick-dropdown">{quickItems.map(item => <button key={item.resource} type="button" onClick={() => openEditor({ resource: item.resource })}><item.icon size={17} /> {t(item.title)}</button>)}</div></>}
            </div>
          </div>
        </header>
        <main id="main-content" className="main-content"><Suspense fallback={<Loading count={5} />}><Outlet /></Suspense></main>
      </div>
    </div>
    {searchOpen && <GlobalSearch close={() => setSearchOpen(false)} />}
    <LinkedRecord />
    {editor && <Suspense fallback={<Modal open title={t('Loading editor…')} onClose={() => setEditor(null)}><Loading count={1} /></Modal>}><RecordEditor key={editor.resource + '/' + (editor.row?.id ?? 'new')} spec={editor} close={() => setEditor(null)} /></Suspense>}
  </WorkspaceContext.Provider>
}

function LinkedRecord() {
  const [params, setParams] = useSearchParams()
  const { pathname } = useLocation()
  const { t, openEditor } = useWorkspace()
  const resource = params.get('resource') ?? ''
  const id = params.get('record') ?? ''
  const active = /^[1-9]\d*$/.test(id) && Object.hasOwn(searchLinks, resource) && searchLinks[resource] === pathname
  const row = useData<Row>('/' + resource + '/' + id, active)
  if (!active) return null

  function close() {
    const next = new URLSearchParams(params)
    next.delete('resource')
    next.delete('record')
    setParams(next, { replace: true })
  }

  return <Modal open title={String(row.data?.title ?? row.data?.name ?? t('Reminder record'))} onClose={close}>
    {row.isPending ? <Loading count={1} /> : row.isError ? <QueryError error={row.error} retry={() => void row.refetch()} /> : <>
      {row.data.description ? <p className="muted">{String(row.data.description)}</p> : null}
      <div className="form-footer"><Button variant="outline" onClick={close}>{t('Close')}</Button><Button onClick={() => { close(); openEditor({ resource, row: row.data }) }}>{t('Edit')}</Button></div>
    </>}
  </Modal>
}

function GlobalSearch({ close }: { close: () => void }) {
  const { t } = useAppearance()
  const { openEditor } = useWorkspace()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(text.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [text])
  const searchReady = term.length >= 2 && term === text.trim()
  const results = useData<Record<string, { id: number; title: string }[]>>(query('/search', { q: term }), searchReady)
  const rows = Object.entries(results.data ?? {}).flatMap(([resource, records]) => records.map(record => ({ resource, ...record })))
  async function openResult(resource: string, id: number) {
    try {
      const result = await api<{ data: Row }>('/' + resource + '/' + id)
      close()
      openEditor({ resource, row: result.data })
    } catch (error) { toast.error(errorText(error)) }
  }
  return <Modal open onClose={close} title={t('Search your workspace')}>
    <div className="search-input"><Search size={19} /><input autoFocus type="search" maxLength={120} placeholder={t('Search tasks, notes, expenses…')} aria-label={t('Search your workspace')} value={text} onChange={event => setText(event.target.value)} /></div>
    {text.trim().length < 2 ? <p className="muted small">{t('Enter at least two characters to search.')}</p>
      : !searchReady || results.isFetching ? <Loading count={2} />
      : results.isError ? <QueryError error={results.error} retry={() => void results.refetch()} />
      : !rows.length ? <Empty title={t('No matching records')} />
      : <ul className="search-results">{rows.map(row => {
        const content = <><span>{row.title}</span><small>{t(schemas[row.resource].plural)}</small></>
        return <li key={row.resource + '-' + row.id}>{row.resource === 'projects'
          ? <Link to={'/projects/' + row.id} onClick={close}>{content}</Link>
          : <button type="button" onClick={() => void openResult(row.resource, row.id)}>{content}</button>}</li>
      })}</ul>}
  </Modal>
}
