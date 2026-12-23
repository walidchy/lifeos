import { useAppearance } from '../lib/appearance'
import { AlertCircle, ArrowLeft, ArrowRight, Inbox, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Modal } from './ui/dialog'
import { Scene } from './Scene'
import { ApiError, errorText, type Page } from '../lib/api'

export function BrandMark() {
  return <svg viewBox="0 0 48 48" focusable="false" aria-hidden="true">
    <defs><clipPath id="lifeos-mark"><rect width="48" height="48" rx="13" /></clipPath></defs>
    <g clipPath="url(#lifeos-mark)"><rect width="48" height="48" fill="#1b2f5b" /><circle className="mark-sun" cx="31" cy="18.5" r="8.5" fill="#f6a93b" />
      <path d="M-2 42 15.5 18.5 23 28.5l6-7.5L50 44v8H-2Z" fill="#fff" /><path d="M-2 40.5Q12 34 25 38.5T50 36v14H-2Z" fill="#c04e31" /></g>
  </svg>
}
export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className="brand"><span className="brand-icon" aria-hidden="true"><BrandMark /></span>{!compact && <span>Life<span>OS</span></span>}</span>
}
export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>
}
export function Empty({ icon: Icon = Inbox, title = 'No records yet', description, action }: { icon?: LucideIcon; title?: string; description?: string; action?: ReactNode }) {
  const { t } = useAppearance()
  return <div className="empty"><span className="empty-icon"><Icon size={21} strokeWidth={1.65} /></span><strong>{t(title)}</strong>{description && <p>{t(description)}</p>}{action}</div>
}
export function Loading({ count = 3 }: { count?: number }) {
  const { t } = useAppearance()

  return <div className="loading" role="status" aria-label={t('Loading')}>{Array.from({ length: count }, (_, index) => <div key={index} className="skeleton" />)}</div>
}
export function QueryError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useAppearance()
  const reference = error instanceof ApiError ? error.requestId : undefined
  return <Empty icon={AlertCircle} title={t('Could not load this page')} description={errorText(error)} action={<>
    {reference && <small className="muted">{t('Request reference')} <code>{reference}</code></small>}
    <Button variant="outline" size="sm" onClick={retry}>{t('Try again')}</Button>
  </>} />
}
export function Pagination<T>({ result, onPage }: { result?: Page<T>; onPage: (page: number) => void }) {
  const { t } = useAppearance()

  const current = result?.meta?.current_page ?? result?.current_page ?? 1
  const last = result?.meta?.last_page ?? result?.last_page ?? 1
  if (last <= 1) return null
  return <div className="pagination"><Button variant="outline" size="sm" disabled={current <= 1} onClick={() => onPage(current - 1)}><ArrowLeft size={15} /> {t('Previous')}</Button><span>{t('Page')} {current} {t('of')} {last}</span><Button variant="outline" size="sm" disabled={current >= last} onClick={() => onPage(current + 1)}>{t('Next')} <ArrowRight size={15} /></Button></div>
}
export function Confirm({ title, description, action, close, confirmLabel = 'Delete', cancelLabel = 'Cancel', password = false }: { title: string; description: string; action: (password: string) => Promise<unknown>; close: () => void; confirmLabel?: string; cancelLabel?: string; password?: boolean }) {
  const { t } = useAppearance()

  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [value, setValue] = useState('')
  return <Modal open onClose={close} title={title} description={description}><form className="editor-form" onSubmit={async event => {
    event.preventDefault()
    setBusy(true)
    setFailure('')
    try { await action(value); close() } catch (error) { setFailure(errorText(error)) } finally { setBusy(false) }
  }}>
    {password && <label className="field">{t('Current password')}<input autoComplete="current-password" type="password" value={value} onChange={e => setValue(e.target.value)} required /></label>}
    {failure && <p role="alert" className="form-error">{failure}</p>}
    <div className="form-footer"><Button type="button" variant="outline" onClick={close}>{t(cancelLabel)}</Button><Button variant="danger" disabled={busy}>{t(busy ? 'Please wait…' : confirmLabel)}</Button></div>
  </form></Modal>
}
export function ErrorPage({ code = 404 }: { code?: number }) {
  const { t } = useAppearance()
  const message = errorMessages[code] ?? errorMessages[500]
  const signIn = code === 401 || code === 419
  const digits = String(code)
  const moon = digits.indexOf('0')
  return <main className="error-page"><Scene minute={70} /><Brand /><section className="error-card">
    <span className="error-code" role="img" aria-label={digits}>{[...digits].map((digit, index) => index === moon ? <i key={index} /> : <span key={index} aria-hidden="true">{digit}</span>)}</span>
    <h1>{t(message[0])}</h1><p>{t(message[1])}</p>
    <div className="error-actions">
      {code >= 500 || code === 408 || code === 429 ? <Button variant="outline" onClick={() => window.location.reload()}>{t('Try again')}</Button> : null}
      <Button asChild><Link to={signIn ? '/login' : '/dashboard'}>{t(signIn ? 'Log in' : 'Open workspace')}</Link></Button>
    </div>
  </section></main>
}

const errorMessages: Record<number, [string, string]> = {
  400: ['Invalid request', 'Open the page again and check the address.'],
  401: ['Sign in to continue', 'This page requires a LifeOS account.'],
  403: ['Access unavailable', 'This page is unavailable for your account or the module is disabled.'],
  404: ['Page not found', 'This page may have moved.'],
  408: ['Request timed out', 'This request took too long. Try again.'],
  419: ['Session expired', 'Sign in again to continue using your workspace.'],
  422: ['Review your input', 'Check the fields and try again.'],
  429: ['Too many requests', 'Wait a moment before trying again.'],
  500: ['Something went wrong', 'Try opening your workspace again.'],
  502: ['Unexpected response', 'LifeOS received an unexpected response.'],
  503: ['Service temporarily unavailable', 'LifeOS is temporarily unavailable. Try again.'],
  504: ['Service timed out', 'This request took too long. Try again.'],
}
export function Progress({ value, label }: { value: number; label: string }) {
  const bounded = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return <div className="progress-track" role="progressbar" aria-label={label} aria-valuenow={Math.round(bounded)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: bounded + '%' }} /></div>
}

export function Ring({ value, label, children }: { value: number; label: string; children: ReactNode }) {
  const bounded = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return <div className="progress-ring" role="progressbar" aria-label={label} aria-valuenow={Math.round(bounded)} aria-valuemin={0} aria-valuemax={100}>
    <svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="37" /><circle className="ring-value" cx="44" cy="44" r="37" pathLength={100} strokeDasharray={`${bounded} 100`} /></svg><span>{children}</span>
  </div>
}
