import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Coffee, Maximize, Pause, Play, Square, Timer, Volume2 } from 'lucide-react'
import { Confirm, Empty, Loading, PageHeading, Pagination, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { SuccessMark } from '../../components/SuccessMark'
import { api, errorText, query, type Page, type User } from '../../lib/api'
import { RelationPicker } from '../records/RelationPicker'
import { useWorkspace } from '../workspace/context'
import './focus.css'

const modes = { focus: 'Focus session', short_break: 'Short break', long_break: 'Long break' } as const
const statuses = { running: 'Running', paused: 'Paused', completed: 'Completed', cancelled: 'Cancelled' } as const
type Kind = keyof typeof modes
type Session = {
  id: number; kind: Kind; state: keyof typeof statuses; duration_seconds: number; remaining_seconds: number | null;
  ends_at: string | null; finished_at: string | null; task_title: string | null; course_title: string | null;
}
type FocusData = {
  active: Session | null; server_time: string; history: Page<Session>;
  totals: { focus_today: number; focus_week: number; study_today: number; study_week: number };
}

function stopwatch(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0')
  return minutes + ':' + (seconds % 60).toString().padStart(2, '0')
}

/** Sixty minutes around the clock, with the time of this session filled in. */
function Dial({ share, kind, children }: { share: number; kind: Kind; children: ReactNode }) {
  return <div className={'focus-dial is-' + kind}><svg viewBox="0 0 260 260" aria-hidden="true">
    {Array.from({ length: 60 }, (_, i) => <line key={i} className={i < Math.round(share * 60) ? 'on' : undefined} x1="130" y1={i % 5 ? 14 : 8} x2="130" y2="30" transform={`rotate(${i * 6} 130 130)`} />)}
  </svg>{children}</div>
}

export function Focus() {
  const { user, t } = useWorkspace()
  const cache = useQueryClient()
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState<Kind>('focus')
  const [minutes, setMinutes] = useState({ focus: '25', short_break: '5', long_break: '15' })
  const [study, setStudy] = useState(false)
  const [task, setTask] = useState('')
  const [course, setCourse] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [immersive, setImmersive] = useState(false)
  const [goalBusy, setGoalBusy] = useState(false)
  const [goalFeedback, setGoalFeedback] = useState('')
  const soundKey = 'lifeos.focus-sound.' + user.id
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem(soundKey) === 'on' } catch { return false }
  })
  const audio = useRef<AudioContext | null>(null)
  const [clock, setClock] = useState(() => Date.now())
  const result = useQuery({
    queryKey: ['focus', page],
    queryFn: async () => ({ payload: (await api<{ data: FocusData }>(query('/focus', { page }))).data, receivedAt: Date.now() }),
  })
  const data = result.data?.payload
  const active = data?.active
  const serverTime = data?.server_time
  const receivedAt = result.data?.receivedAt
  const endsAt = active?.ends_at
  const locale = user.preference?.language ?? 'en'
  const timezone = user.preference?.timezone ?? 'UTC'
  const modules = user.preference?.modules
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone })

  useEffect(() => {
    if (!endsAt || !serverTime || receivedAt === undefined) return
    const delay = Math.max(0, Date.parse(endsAt) - Date.parse(serverTime) - (Date.now() - receivedAt))
    const clock = window.setInterval(() => setClock(Date.now()), 200)
    const refresh = window.setTimeout(() => {
      if (sound && delay > 0 && audio.current?.state === 'running') {
        const context = audio.current
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.frequency.value = 523.25
        gain.gain.setValueAtTime(.09, context.currentTime)
        gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .35)
        tone.connect(gain).connect(context.destination)
        tone.start()
        tone.stop(context.currentTime + .35)
      }
      void cache.invalidateQueries({ queryKey: ['focus'] })
      void cache.invalidateQueries({ queryKey: ['/dashboard'] })
    }, delay + 300)
    return () => {
      window.clearInterval(clock)
      window.clearTimeout(refresh)
    }
  }, [cache, endsAt, receivedAt, serverTime, sound])

  useEffect(() => () => { if (audio.current) void audio.current.close().catch(() => {}) }, [])

  const elapsed = receivedAt === undefined ? 0 : Math.max(0, clock - receivedAt)
  const seconds = endsAt && serverTime
    ? Math.max(0, Math.ceil((Date.parse(endsAt) - Date.parse(serverTime) - elapsed) / 1000))
    : active?.remaining_seconds ?? Math.max(0, Number(minutes[kind]) * 60)

  async function save(path: string, method: 'POST' | 'PATCH', payload: object) {
    setBusy(true)
    setFeedback('')
    try {
      await api(path, method, payload)
      setClock(Date.now())
      await cache.invalidateQueries({ queryKey: ['focus'] })
    } finally {
      setBusy(false)
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sound) enableAudio()
    const payload = kind === 'focus'
      ? { kind, minutes: Number(minutes[kind]), study, task_id: task ? Number(task) : null, course_id: course ? Number(course) : null }
      : { kind, minutes: Number(minutes[kind]) }
    void save('/focus/sessions', 'POST', payload).catch(error => setFeedback(errorText(error)))
  }

  function change(action: 'pause' | 'resume' | 'cancel') {
    if (action === 'resume' && sound) enableAudio()
    return active ? save('/focus/sessions/' + active.id, 'PATCH', { action }) : Promise.resolve()
  }

  function enableAudio() {
    try {
      audio.current ??= new AudioContext()
      void audio.current.resume().catch(() => {})
    } catch { /* The timer remains usable when audio is unavailable. */ }
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('goal')
    setGoalBusy(true); setGoalFeedback('')
    try {
      const result = await api<{ data: User }>('/me/preferences', 'PUT', { focus_goal_minutes: value ? Number(value) : null })
      cache.setQueryData(['/me'], result.data)
      setGoalFeedback(t('Focus goal saved.'))
    } catch (error) { setGoalFeedback(errorText(error)) } finally { setGoalBusy(false) }
  }

  const goal = user.preference?.focus_goal_minutes
  const timer = (showFullscreen: boolean) => active && <>
    <Dial share={seconds / active.duration_seconds} kind={active.kind}><div className="focus-clock" role="timer" aria-label={t('Time remaining')}>{stopwatch(seconds)}</div></Dial>
    <p className="muted focus-session-description" role="status">{t(statuses[active.state])}{active.task_title && ' · ' + active.task_title}{active.course_title && ' · ' + active.course_title}</p>
    <div className="heading-actions focus-actions">
      <Button disabled={busy || seconds === 0} onClick={() => void change(active.state === 'paused' ? 'resume' : 'pause').catch(error => setFeedback(errorText(error)))}>
        {active.state === 'paused' ? <><Play size={17} /> {t('Resume timer')}</> : <><Pause size={17} /> {t('Pause timer')}</>}
      </Button>
      <Button variant="outline" disabled={busy} onClick={() => setConfirm(true)}><Square size={15} /> {t('Cancel timer')}</Button>
      {showFullscreen && <Button variant="ghost" onClick={() => setImmersive(true)}><Maximize size={17} /> {t('Fullscreen focus')}</Button>}
    </div>
  </>

  return <>
    <PageHeading title={t('Focus timer')} description={t('Make time for one task at a time.')} />
    {result.isPending ? <Loading count={3} /> : result.isError || !data ? <QueryError error={result.error} retry={() => void result.refetch()} /> : <>
      <div className="dashboard-grid focus-grid section-gap">
        <section className="panel padded focus-timer" aria-labelledby="focus-current">
          <h2 id="focus-current"><Timer size={19} /> {t(active ? modes[active.kind] : 'Set a timer')}</h2>
          {active ? timer(true) : <form className="focus-form editor-form" onSubmit={start}>
            <Dial share={Math.min(1, Number(minutes[kind]) / 60)} kind={kind}><div className="focus-clock" aria-hidden="true">{stopwatch(Math.max(0, Number(minutes[kind]) || 0) * 60)}</div></Dial>
            <div className="segmented focus-modes" role="group" aria-label={t('Timer type')}>
              {Object.entries(modes).map(([key, label]) => <button type="button" key={key} aria-pressed={kind === key} onClick={() => setKind(key as Kind)}>{t(label)}</button>)}
            </div>
            <label className="field">{t('Duration in minutes')}
              <input type="number" min={1} max={kind === 'focus' ? 180 : 60} required value={minutes[kind]} onChange={event => setMinutes({ ...minutes, [kind]: event.target.value })} />
            </label>
            {kind === 'focus' && <>
              {(!modules || modules.includes('tasks')) && <RelationPicker resource="tasks" label="Related task" value={task} change={setTask} />}
              {(!modules || modules.includes('education')) && <RelationPicker resource="courses" label="Related course" value={course} change={value => { setCourse(value); if (value) setStudy(true) }} />}
              <label className="checkbox-label"><input type="checkbox" checked={study} onChange={event => setStudy(event.target.checked)} /> {t('Count as study time')}</label>
            </>}
            <div className="heading-actions"><Button disabled={busy}><Play size={17} /> {t('Start timer')}</Button></div>
          </form>}
          <label className="checkbox-label focus-sound"><input type="checkbox" checked={sound} onChange={event => {
            const checked = event.target.checked
            setSound(checked)
            if (checked) enableAudio()
            try { localStorage.setItem(soundKey, checked ? 'on' : 'off') } catch { /* Browser storage is optional. */ }
          }} /><Volume2 size={16} aria-hidden="true" /> {t('Play a sound when the timer ends')}</label>
          {feedback && <p role="alert" className="form-error">{t(feedback)}</p>}
        </section>
        <section className="panel padded" aria-labelledby="focus-totals">
          <h2 id="focus-totals"><Clock size={18} /> {t('Time totals')}</h2>
          <dl className="focus-totals">
            {([['Focus today', 'focus_today'], ['Focus this week', 'focus_week'], ['Study today', 'study_today'], ['Study this week', 'study_week']] as const).map(([label, key]) => <div key={key}><dt>{t(label)}</dt><dd>{new Intl.NumberFormat(locale).format(data.totals[key] / 60)} {t('min')}</dd></div>)}
          </dl>
          <form className="focus-goal" onSubmit={saveGoal}>
            <label className="field">{t('Daily focus goal in minutes')}<input key={goal ?? 'unset'} name="goal" type="number" min={1} max={720} defaultValue={goal ?? ''} /></label>
            <Button type="submit" variant="outline" size="sm" busy={goalBusy}>{t('Save goal')}</Button>
            {goalFeedback && <p className="muted small" role="status">{goalFeedback}</p>}
          </form>
          {goal && <div className="focus-goal-progress"><p className="muted small">{t('Daily focus goal')} · {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(data.totals.focus_today / 60)} / {goal} {t('min')}</p><Progress value={data.totals.focus_today / (goal * 60) * 100} label={t('Daily focus goal')} /></div>}
        </section>
      </div>
      <section className="panel" aria-labelledby="focus-history">
        <div className="panel-heading"><h2 id="focus-history">{t('Session history')}</h2></div>
        {data.history.data.length ? <ul className="dashboard-list">{data.history.data.map(session => <li key={session.id}>
          <span className="tile-icon" aria-hidden="true">{session.kind === 'focus' ? <Timer size={17} /> : <Coffee size={17} />}</span>
          <div className="item-title">{t(modes[session.kind])}<span className="record-meta">{[session.task_title, session.course_title, session.finished_at && dates.format(new Date(session.finished_at))].filter(Boolean).join(' · ')}</span></div>
          <span className="pill">{t(statuses[session.state])}</span>
          <span>{session.duration_seconds / 60} {t('min')}</span>
        </li>)}</ul> : <Empty title={t('No sessions yet')} description={t('Completed and cancelled timers appear here.')} />}
        <Pagination result={data.history} onPage={setPage} />
      </section>
    </>}
    {immersive && <Modal open fullscreen title={t('Fullscreen focus')} onClose={() => setImmersive(false)}>
      <div className="immersive-timer">{timer(false) ?? <p className="focus-finished"><SuccessMark /> {t('The timer has ended.')}</p>}{feedback && <p role="alert" className="form-error">{t(feedback)}</p>}</div>
    </Modal>}
    {confirm && <Confirm title={t('Cancel this timer?')} description={t('Cancelled time does not count toward focus or study totals.')} confirmLabel={t('Cancel timer')} close={() => setConfirm(false)} action={async () => { await change('cancel'); setImmersive(false) }} />}
  </>
}
