import { Download, Grip, Keyboard, Monitor, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { useAppearance } from '../../lib/appearance'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, errorText, saveFile, type User } from '../../lib/api'
import { Brand, Confirm, PageHeading } from '../../components/common'
import { Scene } from '../../components/Scene'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { useWorkspace } from '../workspace/context'
import { moduleKeys, nav } from '../workspace/navigation'
import { translate } from '../../lib/i18n'
import { RecordList } from '../records/RecordList'

export function Onboarding({ user }: { user: User }) {
  const navigate = useNavigate()
  const { dark, t } = useAppearance()
  if (user.preference?.onboarded) return <Navigate to="/dashboard" replace />
  return <main className="onboarding-page"><Scene minute={450} dim={dark} />
    <Link to="/" aria-label="LifeOS home"><Brand /></Link>
    <div className="onboarding-layout">
      <div className="onboarding-card panel"><PreferencesForm user={user} onboarding onSaved={() => navigate('/dashboard', { replace: true })} /></div>
      <aside className="onboarding-preview">
        <h2>{t('Start with the tools you need.')}</h2>
        <p>{t('Your priorities and upcoming work will come together on your dashboard. You can change the modules whenever you need to.')}</p>
        <img src={`/showcase/productivity-${dark ? 'dark' : 'light'}.jpg`} srcSet={`/showcase/productivity-${dark ? 'dark' : 'light'}.jpg 1920w`} sizes="1280px" width="1280" height="860" alt={t('LifeOS dashboard showing tasks, calendar events, and habits for a populated demo workspace.')} />
      </aside>
    </div>
  </main>
}

export function Settings() {
  const { user, t } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const [shortcuts, setShortcuts] = useState(false)
  const tab = ['appearance', 'categories', 'tags'].find(option => option === params.get('tab')) ?? 'preferences'
  return <>
    <PageHeading title={t('Settings')} description={t('Manage your preferences, workspace modules, and reminders.')} actions={<>
      <Button variant="outline" onClick={() => setShortcuts(true)}><Keyboard size={17} /> {t('Keyboard shortcuts')}</Button>
      <Button asChild variant="outline"><Link to="/profile"><UserRound size={17} /> {t('Profile')}</Link></Button>
    </>} />
    <div className="tabs">{['Preferences', 'Appearance', 'Categories', 'Tags'].map(option => <button type="button" className={tab === option.toLowerCase() ? 'active' : ''} aria-pressed={tab === option.toLowerCase()} key={option} onClick={() => setParams(option === 'Preferences' ? {} : { tab: option.toLowerCase() }, { replace: true })}>{t(option)}</button>)}</div>
    {tab === 'preferences' ? <section className="panel padded"><PreferencesForm user={user} /></section> : tab === 'appearance' ? <AppearanceSettings /> : <RecordList key={tab} resource={tab} />}
    {shortcuts && <Modal open title={t('Keyboard shortcuts')} onClose={() => setShortcuts(false)}>
      <dl className="shortcut-list">
        <div><dt>{t('Open the command palette')}</dt><dd><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>K</kbd></dd></div>
        <div><dt>{t('Move through command results')}</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd></div>
        <div><dt>{t('Open the selected command result')}</dt><dd><kbd>{t('Enter key')}</kbd></dd></div>
        <div><dt>{t('Move between controls')}</dt><dd><kbd>Tab</kbd> · <kbd>{t('Shift key')}</kbd> + <kbd>Tab</kbd></dd></div>
        <div><dt>{t('Close a dialog or menu')}</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
    </Modal>}
  </>
}

function AppearanceSettings() {
  const { t, theme, setTheme, density, setDensity } = useAppearance()
  const choices = [{ key: 'light', label: 'Light', icon: Sun }, { key: 'dark', label: 'Dark', icon: Moon }, { key: 'system', label: 'Follow device', icon: Monitor }] as const
  return <section className="panel padded appearance-settings">
    <fieldset><legend>{t('Theme')}</legend>
      <div className="appearance-choices">{choices.map(({ key, label, icon: Icon }) => <label className="appearance-choice" key={key}>
        <input type="radio" name="workspace-theme" value={key} checked={theme === key} onChange={() => setTheme(key)} />
        <span className={`appearance-sample appearance-sample-${key}`} aria-hidden="true"><i /><i /><i /></span>
        <span className="appearance-option"><Icon size={17} aria-hidden="true" />{t(label)}</span>
      </label>)}</div>
    </fieldset>
    <fieldset><legend>{t('List density')}</legend><div className="appearance-density">
      {(['comfortable', 'compact'] as const).map(value => <label className="module-option" key={value}><input type="radio" name="workspace-density" value={value} checked={density === value} onChange={() => setDensity(value)} />{t(value === 'comfortable' ? 'Comfortable' : 'Compact')}</label>)}
    </div></fieldset>
    <p className="muted small">{t('Appearance choices are saved in this browser.')}</p>
  </section>
}

function PreferencesForm({ user, onboarding, onSaved }: { user: User; onboarding?: boolean; onSaved?: () => void }) {
  const pref = user.preference
  const cache = useQueryClient()
  const [modules, setModules] = useState(pref?.modules ?? moduleKeys)
  const [language, setLanguage] = useState(pref?.language ?? 'en')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [choosingModules, setChoosingModules] = useState(false)
  const stepTitle = useRef<HTMLHeadingElement>(null)
  const didMount = useRef(false)
  const t = (text: string) => translate(language, text)
  const zones = Intl.supportedValuesOf('timeZone')
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
  const defaultZone = onboarding && (!pref?.timezone || pref.timezone === 'UTC') ? detected : pref?.timezone ?? 'UTC'
  const timezones = [...new Set(['UTC', ...zones, defaultZone, 'Africa/Casablanca'])]
  useEffect(() => {
    if (didMount.current) stepTitle.current?.focus()
    didMount.current = true
  }, [choosingModules])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (onboarding && !choosingModules) { setChoosingModules(true); return }
    setBusy(true); setFailure('')
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries(form)
    const input = { ...values, modules, onboarded: true, ...(onboarding ? {} : { reminders_enabled: form.has('reminders_enabled'), email_notifications: form.has('email_notifications'), quiet_start: values.quiet_start || null, quiet_end: values.quiet_end || null }) }
    try { const result = await api<{ data: User }>('/me/preferences', 'PUT', input); cache.setQueryData(['/me'], result.data); void cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' }); if (!onboarding) toast.success(translate(language, 'Settings saved.')); onSaved?.() }
    catch (error) { setFailure(errorText(error)) } finally { setBusy(false) }
  }
  return <form className="preferences-form" lang={language} onSubmit={submit}>
    {onboarding && <header className="onboarding-intro">
      <ol className="onboarding-steps" aria-label={t('Setup progress')}><li aria-current={!choosingModules ? 'step' : undefined}>{t('Details')}</li><li aria-current={choosingModules ? 'step' : undefined}>{t('Modules')}</li></ol>
      <h1 ref={stepTitle} tabIndex={-1}>{t(choosingModules ? 'Choose your modules' : 'Set up your workspace')}</h1>
      <p>{t(choosingModules ? 'Keep the tools you want to see. You can change them later in Settings.' : 'Choose the language, time zone, and currency you use every day.')}</p>
    </header>}
    <div className="form-grid" hidden={onboarding && choosingModules}>
      <label className="field">{t('Preferred name')}<input name="preferred_name" defaultValue={pref?.preferred_name ?? user.name} maxLength={80} /></label>
      <label className="field">{t('Language')}<select name="language" value={language} onChange={e => setLanguage(e.target.value as 'en' | 'fr')}><option value="en">English</option><option value="fr">Français</option></select></label>
      <label className="field">{t('Timezone')}<select name="timezone" defaultValue={defaultZone}>{timezones.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      <label className="field">{t('Currency')}<select name="currency" defaultValue={pref?.currency ?? 'MAD'}><option value="MAD">{t('MAD · Moroccan dirham')}</option><option value="EUR">{t('EUR · Euro')}</option><option value="USD">{t('USD · US dollar')}</option></select></label>
      {!onboarding && <label className="field">{t('Grading scale')}<input name="grading_scale" type="number" defaultValue={pref?.grading_scale ?? 20} min={1} max={1000} step="0.01" /></label>}
      <label className="field field-full">{t('Personal goals')}<textarea name="intentions" defaultValue={pref?.intentions ?? ''} rows={3} maxLength={4000} placeholder={t('What do you want to make more time for?')} /></label>
    </div>
    <fieldset className="module-fieldset" hidden={onboarding && !choosingModules}><legend className={onboarding ? 'sr-only' : undefined}><Grip size={16} /> {t('Your modules')}</legend><div className="module-options">{nav.filter(item => moduleKeys.includes(item.key)).map(item => <label key={item.key} className={'module-option' + (modules.includes(item.key) ? ' selected' : '')}><input type="checkbox" checked={modules.includes(item.key)} onChange={e => setModules(e.target.checked ? [...modules, item.key] : modules.filter(key => key !== item.key))} /><item.icon size={17} /> {t(item.label)}</label>)}</div></fieldset>
    {!onboarding && <fieldset className="module-fieldset"><legend>{t('Reminders')}</legend><div className="form-grid">
      <label className="checkbox-label"><input name="reminders_enabled" type="checkbox" defaultChecked={pref?.reminders_enabled ?? true} /> {t('In-app reminders')}</label>
      <label className="checkbox-label"><input name="email_notifications" type="checkbox" defaultChecked={pref?.email_notifications ?? false} /> {t('Email when delivery is configured')}</label>
      <label className="field">{t('Quiet period starts')}<input name="quiet_start" type="time" defaultValue={pref?.quiet_start?.slice(0, 5) ?? ''} /></label>
      <label className="field">{t('Quiet period ends')}<input name="quiet_end" type="time" defaultValue={pref?.quiet_end?.slice(0, 5) ?? ''} /></label>
    </div></fieldset>}
    {failure && <p className="form-error" role="alert">{failure}</p>}
    <div className="form-footer">{onboarding && choosingModules && <Button type="button" variant="outline" disabled={busy} onClick={() => setChoosingModules(false)}>{t('Back')}</Button>}<Button busy={busy}>{busy ? t('Saving…') : onboarding ? t(choosingModules ? 'Open workspace' : 'Continue') : t('Save settings')}</Button></div>
  </form>
}

export function Profile() {
  const { user, t } = useWorkspace()
  const [confirm, setConfirm] = useState(false)
  const [working, setWorking] = useState('')
  const cache = useQueryClient()
  const navigate = useNavigate()
  const submit = async (event: FormEvent<HTMLFormElement>, endpoint: string) => {
    event.preventDefault(); setWorking(endpoint)
    const form = event.currentTarget
    try {
      const response = await api<{ data: User } | undefined>('/me/' + endpoint, 'PUT', Object.fromEntries(new FormData(form)))
      if (response?.data) { cache.setQueryData(['/me'], response.data); const input = form.elements.namedItem('current_password') as HTMLInputElement; input.value = '' }
      else form.reset()
      toast.success(t(endpoint === 'profile' ? 'Profile updated.' : 'Password updated.'))
    } catch (error) { toast.error(errorText(error)) } finally { setWorking('') }
  }
  return <>
    <PageHeading title={t('Profile')} description={t('Manage your sign-in information and personal data.')} />
    <div className="settings-grid"><section className="panel padded"><h2>{t('Account details')}</h2>
      <form className="stack-form" onSubmit={event => void submit(event, 'profile')}><label className="field">{t('Name')}<input required name="name" defaultValue={user.name} autoComplete="name" /></label><label className="field">{t('Email address')}<input required type="email" name="email" defaultValue={user.email} autoComplete="email" /></label><label className="field">{t('Current password to change email')}<input type="password" name="current_password" autoComplete="current-password" /></label><Button disabled={!!working}>{t('Save profile')}</Button></form>
    </section><section className="panel padded"><h2><ShieldCheck size={19} /> {t('Change password')}</h2>
      <form className="stack-form" onSubmit={event => void submit(event, 'password')}><label className="field">{t('Current password')}<input type="password" name="current_password" required autoComplete="current-password" /></label><label className="field">{t('New password')}<input type="password" name="password" minLength={10} required autoComplete="new-password" /></label><label className="field">{t('Confirm new password')}<input type="password" name="password_confirmation" required autoComplete="new-password" /></label><Button disabled={!!working}>{t('Change password')}</Button></form>
    </section></div>
    <section className="panel padded data-section"><div><h2>{t('Your data')}</h2><p className="muted">{t('Download a copy of your data or permanently delete your account.')}</p></div><div className="heading-actions"><Button variant="outline" onClick={() => void saveFile('/me/export', 'lifeos-export.json').catch(error => toast.error(errorText(error)))}><Download size={16} /> {t('Export data')}</Button><Button variant="danger" onClick={() => setConfirm(true)}>{t('Delete account')}</Button></div></section>
    {confirm && <Confirm password title={t('Delete your LifeOS account?')} description={t('This permanently deletes your account and all workspace data.')} close={() => setConfirm(false)} action={async password => { await api('/me', 'DELETE', { password }); cache.clear(); cache.setQueryData(['/me'], null); navigate('/', { replace: true }) }} />}
  </>
}
