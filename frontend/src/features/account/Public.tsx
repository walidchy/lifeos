import { CalendarDays, CircleCheck, GraduationCap, LockKeyhole, Menu, Moon, Sun, Timer, Wallet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Brand } from '../../components/common'
import { Scene } from '../../components/Scene'
import { SuccessMark } from '../../components/SuccessMark'
import { Button } from '../../components/ui/button'
import { useAppearance } from '../../lib/appearance'
import { LandingDay } from './LandingDay'

const previews = [
  { id: 'productivity', title: 'Productivity', icon: CalendarDays, tone: 'clay', description: 'See your schedule, priorities, and projects in one place.', alt: 'LifeOS dashboard showing tasks, calendar events, and habits for a populated demo workspace.' },
  { id: 'finance', title: 'Finance', icon: Wallet, tone: 'ochre', description: 'Follow your spending, budgets, and savings in the same workspace.', alt: 'LifeOS finance overview showing cash flow and account totals from demo transactions.' },
  { id: 'education', title: 'Education', icon: GraduationCap, tone: 'fig', description: 'Keep courses, grades, and upcoming deadlines together.', alt: 'LifeOS education overview showing demo courses, grades, and an upcoming exam.' },
  { id: 'growth', title: 'Personal growth', icon: CircleCheck, tone: 'leaf', description: 'Check in on your habits and make steady progress toward your goals.', alt: 'LifeOS habits page showing daily demo routines, check-ins, and streaks.' },
] as const

const sections = [['#product', 'Product'], ['#features', 'Features'], ['#workflow', 'How it works']] as const
const steps = [
  { title: 'Start with a plan', detail: 'Choose up to three priorities. See what’s already on your calendar before adding more.', screen: 'planner-mobile', alt: 'LifeOS daily planner on a phone with three sample priorities.', icon: CalendarDays },
  { title: 'Make time to focus', detail: 'Connect a focus session to a task or course and keep your attention on one thing at a time.', screen: 'focus-mobile', alt: 'LifeOS focus timer on a phone with its session and break controls.', icon: Timer },
  { title: 'Check in and reflect', detail: 'Log a routine and see how it has been going over the last eight weeks.', screen: 'habits-mobile', alt: 'LifeOS habits on a phone with a daily check-in and eight-week history.', icon: CircleCheck },
] as const

function WorkflowPreview() {
  const { t } = useAppearance()
  const section = useRef<HTMLElement>(null)
  const selectedManually = useRef(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const wide = window.matchMedia('(min-width: 900px)')
    if (!('IntersectionObserver' in window)) return
    const observe = new IntersectionObserver(entries => {
      if (!wide.matches || selectedManually.current) return
      const visible = entries.find(entry => entry.isIntersecting)
      if (visible?.target instanceof HTMLElement) setActive(Number(visible.target.dataset.storyStep))
    }, { rootMargin: '-37% 0px -42% 0px' })
    section.current?.querySelectorAll('[data-story-step]').forEach(step => observe.observe(step))
    return () => observe.disconnect()
  }, [])

  const preview = steps[active]
  return <section ref={section} className="landing-workflow landing-section landing-wrap" id="workflow" aria-labelledby="workflow-title">
    <div className="workflow-copy">
      <h2 id="workflow-title">{t('From the first plan to the last check-in.')}</h2>
      <ol>{steps.map(({ title, detail, icon: Icon }, index) => <li key={title} data-story-step={index}>
        <button type="button" aria-pressed={active === index} aria-controls="workflow-preview" onClick={() => {
          selectedManually.current = true
          setActive(index)
        }}>{index === 2 && active === index ? <SuccessMark size={19} /> : <Icon size={19} aria-hidden="true" />}<span>{t(title)}</span></button>
        <p>{t(detail)}</p>
      </li>)}</ol>
    </div>
    <div className="workflow-device" id="workflow-preview"><figure className="landing-phone">
      <img key={preview.screen} src={`/showcase/${preview.screen}.jpg`} srcSet={`/showcase/${preview.screen}.jpg 780w`} sizes="390px" width="390" height="770" alt={t(preview.alt)} loading="lazy" decoding="async" />
    </figure></div>
  </section>
}

function ProductPreview({ dark }: { dark: boolean }) {
  const { t } = useAppearance()
  const [category, setCategory] = useState<(typeof previews)[number]['id']>('productivity')
  const [theme, setTheme] = useState<'light' | 'dark' | undefined>()
  const preview = previews.find(item => item.id === category) ?? previews[0]
  const variant = theme ?? (dark ? 'dark' : 'light')
  return <section className="product-showcase landing-section landing-wrap" id="features" aria-labelledby="showcase-title">
    <div className="section-intro"><h2 id="showcase-title">{t('Four ways to use one workspace.')}</h2><p>{t('Explore the real app with sample records.')}</p></div>
    <div className="showcase-layout">
      <fieldset className="showcase-categories"><legend className="sr-only">{t('Preview section')}</legend>
        {previews.map(item => <label key={item.id} className={'tone-' + item.tone}><input className="sr-only" type="radio" name="preview-section" checked={category === item.id} onChange={() => setCategory(item.id)} /><span><item.icon size={20} aria-hidden="true" /> {t(item.title)}</span></label>)}
      </fieldset>
      <figure className="showcase-content">
        <div className="showcase-toolbar"><p>{t(preview.description)}</p><div className="preview-themes" role="group" aria-label={t('Preview theme')}>
          <button type="button" aria-pressed={variant === 'light'} onClick={() => setTheme('light')}><Sun size={15} /> {t('Light')}</button>
          <button type="button" aria-pressed={variant === 'dark'} onClick={() => setTheme('dark')}><Moon size={15} /> {t('Dark')}</button>
        </div></div>
        <img className="showcase-image" key={preview.id + variant} src={`/showcase/${preview.id}-${variant}.jpg`} srcSet={`/showcase/${preview.id}-${variant}.jpg 1920w`} sizes="1280px" alt={t(preview.alt)} width="1280" height="860" loading="lazy" decoding="async" />
      </figure>
    </div>
  </section>
}

export function Landing({ signedIn }: { signedIn: boolean }) {
  const { dark, t } = useAppearance()
  if (signedIn) return <Navigate to="/dashboard" replace />
  const theme = dark ? 'dark' : 'light'
  return <div className="landing">
    <header className="landing-header landing-wrap">
      <Link to="/" aria-label="LifeOS home"><Brand /></Link>
      <nav className="landing-nav" aria-label={t('Main navigation')}>{sections.map(([href, title]) => <a key={href} href={href}>{t(title)}</a>)}</nav>
      <div className="landing-controls"><PublicTools /><Button className="landing-login" variant="ghost" asChild><Link to="/login">{t('Log in')}</Link></Button><Button className="landing-header-cta" asChild><Link to="/register">{t('Get started')}</Link></Button></div>
      <details className="landing-menu" onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}><summary aria-label={t('Open menu')}><Menu size={22} /></summary><nav aria-label={t('Mobile navigation')}>
        {sections.map(([href, title]) => <a key={href} href={href} onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>{t(title)}</a>)}
        <Link to="/login">{t('Log in')}</Link><Link to="/register">{t('Get started')}</Link>
      </nav></details>
    </header>
    <main id="product">
      <LandingDay>
        <h1 id="landing-title">{t('Your life,')} <em>{t('in sync.')}</em></h1><p>{t('Plan your time, manage your money, and make room for what matters in one personal workspace.')}</p>
        <div className="landing-cta"><Button asChild><Link to="/register">{t('Create an account')}</Link></Button><Button variant="outline" asChild><a href="#features">{t('Explore LifeOS')}</a></Button></div>
      </LandingDay>
      <figure className="landing-window landing-wrap"><div className="landing-window-title"><i /><i /><i /><span>{t('LifeOS workspace preview')}</span></div><picture><source media="(max-width: 540px)" srcSet={`/showcase/dashboard-mobile-${theme}.jpg 780w`} sizes="390px" width="390" height="524" /><img src={`/showcase/productivity-${theme}.jpg`} srcSet={`/showcase/productivity-${theme}.jpg 1920w`} sizes="1280px" width="1280" height="860" alt={t(previews[0].alt)} fetchPriority="high" /></picture></figure>
      <ProductPreview dark={dark} />
      <WorkflowPreview />
      <section className="landing-invitation landing-section">
        <Scene minute={dark ? 1230 : 1092} dim={dark} />
        <div className="landing-wrap"><div><span className="local-label"><LockKeyhole size={17} /> {t('Runs on your own computer')}</span><h2>{t('Make space for what matters.')}</h2><p>{t('Run LifeOS locally with PostgreSQL. Your workspace requires an account, and the core tools work without paid services.')}</p></div>
        <Button asChild><Link to="/register">{t('Create an account')}</Link></Button></div>
      </section>
    </main>
    <footer className="landing-footer landing-wrap">
      <div className="landing-footer-brand">
        <Link to="/" aria-label="LifeOS home"><Brand /></Link>
        <p>{t('By Walid Chyboub')}</p>
      </div>
      <nav aria-label={t('Footer navigation')}>
        <a href="#product">{t('Product')}</a><a href="#features">{t('Features')}</a>
        <Link to="/login">{t('Log in')}</Link>
      </nav>
    </footer>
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
