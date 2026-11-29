import { useId, useMemo, useState } from 'react'
import { Controller, useForm, type Control } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Confirm } from '../../components/common'
import { SuccessMark } from '../../components/SuccessMark'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/dialog'
import { api, ApiError, errorText, localDay, type Row } from '../../lib/api'
import { useWorkspace } from '../workspace/context'
import { dayNames, label, schemas, type Field } from './schema'
import { RelationPicker } from './RelationPicker'

type Values = Record<string, string | boolean | number[]>
export type EditorSpec = { resource: string; row?: Row; defaults?: Record<string, unknown> }

export function minorUnits(input: string): number {
  const amount = input.trim()
  if (!/^-?\d{1,11}([.,]\d{1,2})?$/.test(amount)) throw new Error('Use an amount with up to two decimal places.')
  const [major, minor = ''] = amount.replace(/^-/, '').split(/[.,]/)
  return (amount.startsWith('-') ? -1 : 1) * (Number(major) * 100 + Number(minor.padEnd(2, '0')))
}

function wallTime(value: unknown, timezone: string) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value))) return String(value)
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16)
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  const map = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return map.year + '-' + map.month + '-' + map.day + 'T' + map.hour + ':' + map.minute
}
function toInput(field: Field, value: unknown, zone: string): Values[string] {
  if (field.type === 'boolean') return Boolean(value)
  if (field.type === 'days' || field.type === 'tags') return Array.isArray(value) ? value.map(Number) : []
  if (value === null || value === undefined) return ''
  if (field.type === 'money') return (Number(value) / 100).toFixed(2)
  if (field.type === 'datetime-local') return wallTime(value, zone)
  if (field.type === 'date') return String(value).slice(0, 10)
  if (field.type === 'time' || field.type === 'month') return String(value).slice(0, 5 + Number(field.type === 'month') * 2)
  if (field.type === 'links') return Array.isArray(value) ? value.join('\n') : String(value)
  return String(value)
}

export function RecordEditor({ spec, close, onSaved }: { spec: EditorSpec; close: () => void; onSaved?: (row: Row) => void }) {
  const { user, t } = useWorkspace()
  const zone = typeof spec.row?.timezone === 'string' ? spec.row.timezone : user.preference?.timezone ?? 'UTC'
  const today = localDay(zone)
  const schema = schemas[spec.resource]
  const fields = schema.fields
  const queryClient = useQueryClient()
  const [failure, setFailure] = useState('')
  const [addingAccount, setAddingAccount] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const defaults = Object.fromEntries(fields.map(field => {
    if (spec.row && Object.hasOwn(spec.row, field.key)) return [field.key, toInput(field, spec.row[field.key], zone)]
    const value = spec.defaults?.[field.key]
    if (value !== undefined && value !== null && value !== '') return [field.key, toInput(field, value, zone)]
    const fallback = field.default
    if (field.type === 'money' && fallback !== undefined) return [field.key, fallback]
    if (field.key === 'currency') return [field.key, user.preference?.currency ?? fallback]
    if (fallback === 'today') return [field.key, today]
    if (fallback === 'todayT09:00') return [field.key, today + 'T09:00']
    if (fallback === 'month') return [field.key, today.slice(0, 7)]
    if (fallback === 'scale') return [field.key, String(user.preference?.grading_scale ?? 20)]
    return [field.key, fallback ?? toInput(field, undefined, zone)]
  })) as Values
  const rules = useMemo(() => z.record(z.string(), z.union([z.string(), z.boolean(), z.array(z.number())])).superRefine((values, ctx) => {
    fields.forEach(field => {
      if (field.when && values[field.when[0]] !== field.when[1]) return
      const value = values[field.key]
      if (field.required && (value === '' || (Array.isArray(value) && value.length === 0))) ctx.addIssue({ code: 'custom', path: [field.key], message: t(field.label) + ' ' + t('is required.') })
      if (field.type === 'money' && typeof value === 'string' && value !== '') {
        try { if (field.min !== undefined && minorUnits(value) < field.min * 100) throw new Error(t('Enter an amount of at least') + ' ' + field.min + '.') }
        catch (error) { ctx.addIssue({ code: 'custom', path: [field.key], message: errorText(error) }) }
      }
    })
  }), [fields, t])
  const form = useForm<Values>({ defaultValues: defaults, resolver: zodResolver(rules) })
  const values = form.watch()
  const { dirtyFields, isDirty, isSubmitting } = form.formState
  const submit = form.handleSubmit(async data => {
    setFailure('')
    const body: Record<string, unknown> = {}
    for (const field of fields) {
      if (field.when && data[field.when[0]] !== field.when[1]) continue
      if (field.type === 'tags' && spec.row && !dirtyFields.tag_ids) continue
      const value = data[field.key]
      if (value === '') { body[field.key] = null; continue }
      body[field.key] = field.type === 'money' ? minorUnits(String(value))
        : field.type === 'relation' || field.type === 'number' ? Number(value)
        : field.type === 'month' ? value + '-01'
        : field.type === 'links' ? String(value).split('\n').map(link => link.trim()).filter(Boolean) : value
    }
    if (spec.resource === 'events') body.timezone = zone
    try {
      const result = await api<{ data: Row }>('/' + spec.resource + (spec.row ? '/' + spec.row.id : ''), spec.row ? 'PUT' : 'POST', body)
      void queryClient.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' })
      const completedGoal = spec.resource === 'goals' && result.data.status === 'completed' && spec.row?.status !== 'completed'
      if (completedGoal) toast.success(t('Goal completed.'), { icon: <SuccessMark size={17} /> })
      else toast.success(t('Record saved.'))
      onSaved?.(result.data)
      close()
    } catch (error) {
      if (error instanceof ApiError && error.errors) Object.entries(error.errors).forEach(([key, messages]) => form.setError(key, { message: messages[0] }))
      setFailure(errorText(error))
    }
  })

  function requestClose() {
    if (isSubmitting) return
    if (isDirty) setConfirmDiscard(true)
    else close()
  }

  return <><Modal title={t((spec.row ? 'Edit' : 'New') + ' ' + schema.singular)} open drawer={spec.resource !== 'accounts' && fields.length > 4} onClose={requestClose}>
    <form className="editor-form" onSubmit={submit}>
      <div className="form-grid">
        {fields.filter(field => !field.when || values[field.when[0]] === field.when[1]).map(field => <EditorField key={field.key} field={field} control={form.control} resource={spec.resource} exclude={spec.row?.id} existing={Boolean(spec.row)} onAddAccount={field.key === 'account_id' ? () => setAddingAccount(true) : undefined} />)}
      </div>
      {failure && <p role="alert" className="form-error">{failure}</p>}
      <div className="form-footer"><Button type="button" variant="outline" disabled={isSubmitting} onClick={requestClose}>{t('Cancel')}</Button><Button busy={isSubmitting}>{isSubmitting ? t('Saving…') : t('Save')}</Button></div>
    </form>
  </Modal>{addingAccount && <RecordEditor spec={{ resource: 'accounts' }} close={() => setAddingAccount(false)} onSaved={account => {
    form.setValue('account_id', String(account.id), { shouldDirty: true, shouldValidate: true })
  }} />}{confirmDiscard && <Confirm title={t('Discard changes?')} description={t('You have unsaved changes in this form.')} cancelLabel="Keep editing" confirmLabel="Discard changes" close={() => setConfirmDiscard(false)} action={async () => close()} />}</>
}

function EditorField({ field, control, resource, exclude, existing, onAddAccount }: { field: Field; control: Control<Values>; resource: string; exclude?: number; existing: boolean; onAddAccount?: () => void }) {
  const { t } = useWorkspace()
  const id = useId()
  const full = ['textarea', 'links', 'boolean', 'days', 'tags'].includes(field.type) || field.key === 'title'
  return <Controller name={field.key} control={control} render={({ field: input, fieldState }) => {
    const common = { id, 'aria-invalid': Boolean(fieldState.error), 'aria-describedby': fieldState.error ? id + '-error' : undefined, onBlur: input.onBlur, ref: input.ref }
    const stringValue = String(input.value ?? '')
    const array = Array.isArray(input.value) ? input.value : []
    const toggle = (index: number) => input.onChange(array.includes(index) ? array.filter(value => value !== index) : [...array, index])
    return <div className={'field ' + (full ? 'field-full' : '')}>
      {field.type !== 'boolean' && <label htmlFor={id}>{t(field.label)}{field.required && <span className="required"> *</span>}</label>}
      {field.type === 'boolean' ? <label className="checkbox-label"><input {...common} type="checkbox" checked={Boolean(input.value)} onChange={e => input.onChange(e.target.checked)} /> {t(field.label)}</label>
        : field.type === 'textarea' || field.type === 'links' ? <textarea {...common} value={stringValue} onChange={input.onChange} rows={field.type === 'links' ? 2 : 4} />
        : field.type === 'relation' ? <RelationPicker input={common} label={field.label} resource={field.resource ?? 'tags'} module={field.filter} exclude={field.key === 'parent_id' ? exclude : undefined} required={field.required} value={stringValue} change={input.onChange} onEmpty={onAddAccount} />
        : field.type === 'select' ? <select {...common} value={stringValue} onChange={input.onChange} disabled={existing && ((resource === 'accounts' && field.key === 'currency') || (resource === 'categories' && field.key === 'module'))}>
          <option value="">{t(field.required ? 'Select…' : 'None')}</option>
          {field.options?.map(option => <option key={option} value={option}>{t(field.key === 'weekday' ? dayNames[Number(option) - 1] : label(option))}</option>)}
        </select>
        : field.type === 'tags' ? <RelationPicker input={common} label={field.label} resource="tags" multiple value={array} change={input.onChange} />
        : field.type === 'days' ? <div id={id} className="toggle-row" role="group" aria-label={t(field.label)}>
          {dayNames.map((day, index) => <button type="button" key={day} aria-label={t(day)} aria-pressed={array.includes(index + 1)} className="chip" onClick={() => toggle(index + 1)}>{t(day).slice(0, 3)}</button>)}
        </div>
        : <input {...common} type={field.type === 'money' ? 'text' : field.type} inputMode={field.type === 'money' ? 'decimal' : undefined} step={field.type === 'number' ? 'any' : undefined} min={field.min} value={stringValue} onChange={input.onChange} />}
      {fieldState.error && <span id={id + '-error'} className="form-error">{fieldState.error.message}</span>}
    </div>
  }} />
}
