import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { api, errorText, niceDay, type Habit } from '../../lib/api'
import { useWorkspace } from '../workspace/context'

export function HabitCheckIn({ habit, date, close }: { habit: Habit; date: string; close: () => void }) {
  const { user, t } = useWorkspace()
  const cache = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = date === habit.date ? habit.today_value : habit.heatmap[date]

  async function save(value: number | null) {
    setBusy(true)
    setError('')
    try {
      await api('/habits/' + habit.id + '/completion', 'PUT', { date, value })
      await cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
      close()
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  return <Modal open title={t('Log habit') + ' · ' + habit.title} description={niceDay(date, user.preference?.language)} onClose={close}>
    <form className="editor-form" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      void save(habit.kind === 'boolean' ? 1 : Number(form.get('value')))
    }}>
      {habit.kind === 'numeric' && <label className="field">{t('Value')}<input type="number" name="value" step="0.01" min="0.01" required defaultValue={current ?? habit.target} /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-footer">
        <Button type="button" variant="outline" onClick={() => void save(null)} disabled={busy || current == null}>{t('Clear entry')}</Button>
        <Button disabled={busy || !habit.editable_dates.includes(date)}>{t('Save check-in')}</Button>
      </div>
    </form>
  </Modal>
}
