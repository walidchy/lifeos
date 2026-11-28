import { ArrowUpRight, CalendarDays, Check, CircleCheck, ClipboardList, Clock3, LayoutDashboard, LockKeyhole, Moon, Plus, Sun, Wallet } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { Brand } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useAppearance } from '../../lib/appearance'

export const features = [
  { icon: ClipboardList, name: 'Tasks', detail: 'Plan your day' },
  { icon: CalendarDays, name: 'Calendar', detail: 'See what’s ahead' },
  { icon: Wallet, name: 'Finance', detail: 'Track your spending' },
  { icon: CircleCheck, name: 'Habits', detail: 'Build a routine' },
]
export function Landing({ signedIn }: { signedIn: boolean }) {
  const { t } = useAppearance()
  if (signedIn) return <Navigate to="/dashboard" replace />
  return <div className="landing">
    <header className="landing-header"><Link to="/" aria-label="LifeOS home"><Brand /></Link><div><PublicTools /><Button className="landing-login" variant="ghost" asChild><Link to="/login">{t('Log in')}</Link></Button><Button asChild><Link to="/register">{t('Get started')} <ArrowUpRight size={16} /></Link></Button></div></header>
    <main className="landing-main">
      <div className="landing-hero">
        <div className="landing-copy"><span className="landing-kicker"><span /> {t('PERSONAL WORKSPACE')}</span><h1>{t('Life, a little')} <em>{t('more organized.')}</em></h1><p>{t('Bring tasks, schedules, money, and habits together in one private workspace.')}</p><div className="landing-cta"><Button asChild><Link to="/register">{t('Create an account')} <ArrowUpRight size={17} /></Link></Button><Button variant="outline" asChild><Link to="/login">{t('Log in')}</Link></Button></div><span className="landing-private"><LockKeyhole size={15} /> {t('Your workspace is private.')}</span></div>
        <div className="preview-frame" aria-label={t('LifeOS workspace preview')}>
          <div className="preview-glow" aria-hidden="true" />
          <div className="screen"><div className="screen-sidebar"><Brand compact /><span className="screen-nav active"><LayoutDashboard size={14} /> {t('Dashboard')}</span>{features.map(item => <span className="screen-nav" key={item.name}><item.icon size={14} /> {t(item.name)}</span>)}</div>
          <div className="screen-main"><div className="screen-top"><span>{t('My workspace / Dashboard')}</span><span className="preview-tag">{t('Preview')}</span></div><div className="screen-body"><div className="preview-date"><CalendarDays size={12} /> {t('YOUR DAILY OVERVIEW')}</div><strong className="screen-title">{t('Your day, in view.')}</strong><div className="screen-banner"><div><strong>{t('Make a little time.')}</strong><span>{t('Keep your next steps close.')}</span></div><CircleCheck size={29} strokeWidth={1.3} /></div><div className="screen-panels"><div><span className="tile-icon green"><ClipboardList size={15} /></span><strong>{t('Today’s tasks')}</strong><span className="screen-line"><Check size={12} /> {t('Make a plan')}</span><span className="screen-line"><Plus size={12} /> {t('Add a task')}</span></div><div><span className="tile-icon blue"><CalendarDays size={15} /></span><strong>{t('Calendar')}</strong><span className="screen-line"><Clock3 size={12} /> {t('Next on your schedule')}</span><span className="screen-line"><Plus size={12} /> {t('Add an event')}</span></div></div></div></div></div>
        </div>
      </div>
      <section className="landing-features" aria-label={t('LifeOS modules')}>{features.map(item => <article key={item.name}><span className="tile-icon green"><item.icon size={18} /></span><div><h2>{t(item.name)}</h2><p>{t(item.detail)}</p></div></article>)}</section>
    </main>
    <footer className="landing-footer"><Brand /><span>{t('LifeOS personal workspace')}</span></footer>
  </div>
}
export function PublicTools() {
  const { dark, toggleTheme, language, setLanguage, t } = useAppearance()
  return <div className="public-tools">
    <select aria-label={t('Language')} value={language} onChange={event => setLanguage(event.target.value)}>
      <option value="en">EN</option><option value="fr">FR</option>
    </select>
    <button type="button" className="icon-action" onClick={toggleTheme} aria-label={t(dark ? 'Light mode' : 'Dark mode')}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
  </div>
}
