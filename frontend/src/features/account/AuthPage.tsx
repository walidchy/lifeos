import { Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Brand } from '../../components/common'
import { DayArc } from '../../components/DayArc'
import { Scene, sceneAt, useMinute } from '../../components/Scene'
import { Button } from '../../components/ui/button'
import { api, errorText, type User } from '../../lib/api'
import { useAppearance } from '../../lib/appearance'
import { PublicTools } from './Public'

type Mode = 'login' | 'register' | 'forgot-password' | 'reset-password'
const authSchema = z.object({ name: z.string(), email: z.email('Enter a valid email address.'), password: z.string(), password_confirmation: z.string() })
type AuthFields = z.infer<typeof authSchema>
const messages: Record<Mode, [string, string, string]> = {
  login: ['Welcome back', 'Sign in to your LifeOS workspace.', 'Log in'],
  register: ['Create an account', 'Start organizing your life in one place.', 'Create account'],
  'forgot-password': ['Reset your password', 'Enter the email address associated with your workspace.', 'Send reset link'],
  'reset-password': ['Choose a new password', 'Use at least 10 characters.', 'Reset password'],
}
export function AuthPage({ mode, signedIn }: { mode: Mode; signedIn: boolean }) {
  const { dark, t } = useAppearance()
  const minute = useMinute(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [params] = useSearchParams()
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const rules = authSchema.superRefine((input, ctx) => {
    if (mode === 'register' && !input.name.trim()) ctx.addIssue({ code: 'custom', path: ['name'], message: 'Enter your name.' })
    if ((mode === 'register' || mode === 'reset-password') && input.password.length < 10) ctx.addIssue({ code: 'custom', path: ['password'], message: 'Use at least 10 characters.' })
    if (mode === 'login' && !input.password) ctx.addIssue({ code: 'custom', path: ['password'], message: 'Enter your password.' })
    if (mode === 'reset-password' && input.password !== input.password_confirmation) ctx.addIssue({ code: 'custom', path: ['password_confirmation'], message: 'Passwords must match.' })
  })
  const form = useForm<AuthFields>({ resolver: zodResolver(rules), defaultValues: { name: '', email: params.get('email') ?? '', password: '', password_confirmation: '' } })
  const submit = form.handleSubmit(async values => {
    setFailure('')
    setMessage('')
    try {
      const body = { ...values, token: params.get('token') }
      const result = await api<{ data: User } | undefined>('/auth/' + mode, 'POST', body)
      if (result?.data) {
        cache.setQueryData(['/me'], result.data)
        navigate(result.data.preference?.onboarded ? '/dashboard' : '/onboarding', { replace: true })
      } else {
        if (mode === 'reset-password') {
          cache.clear()
          cache.setQueryData(['/me'], null)
        }
        setMessage(mode === 'forgot-password' ? 'If the address belongs to a LifeOS account, a reset link will arrive by email.' : 'Your password has been reset. You can now log in.')
      }
    } catch (error) { setFailure(errorText(error)) }
  })
  if (signedIn && (mode === 'login' || mode === 'register')) return <Navigate to="/dashboard" replace />
  const [title, description, cta] = messages[mode]
  return <main className="auth-page" data-light={sceneAt(minute, dark).bright || undefined}>
    <Scene minute={minute} dim={dark} /><div className="auth-sun" aria-hidden="true"><DayArc minute={minute} items={[]} label="" /></div>
    <div className="auth-header"><Link to="/" aria-label="LifeOS home"><Brand /></Link><PublicTools /></div>
    <div className="auth-body"><div className="auth-card"><h1>{t(title)}</h1><p>{t(description)}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label className="field">{t('Full name')}<input autoComplete="name" placeholder="Alex Morgan" aria-invalid={!!form.formState.errors.name} {...form.register('name')} />{form.formState.errors.name && <span className="form-error">{t(form.formState.errors.name.message ?? '')}</span>}</label>}
        <label className="field">{t('Email address')}<input type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!form.formState.errors.email} {...form.register('email')} />{form.formState.errors.email && <span className="form-error">{t(form.formState.errors.email.message ?? '')}</span>}</label>
        {mode !== 'forgot-password' && <div className="field"><label htmlFor="auth-password">{t('Password')}</label><div className="auth-password"><input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-invalid={!!form.formState.errors.password} {...form.register('password')} /><button type="button" className="icon-action" aria-label={t(showPassword ? 'Hide password' : 'Show password')} aria-controls="auth-password" onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{form.formState.errors.password && <span className="form-error">{t(form.formState.errors.password.message ?? '')}</span>}</div>}
        {mode === 'reset-password' && <label className="field">{t('Confirm password')}<input type="password" autoComplete="new-password" aria-invalid={!!form.formState.errors.password_confirmation} {...form.register('password_confirmation')} />{form.formState.errors.password_confirmation && <span className="form-error">{t(form.formState.errors.password_confirmation.message ?? '')}</span>}</label>}
        {mode === 'login' && <Link className="auth-link align-end" to="/forgot-password">{t('Forgot password?')}</Link>}
        {failure && <p role="alert" className="form-error">{t(failure)}</p>}{message && <p role="status" className="success-message">{t(message)}</p>}
        <Button busy={form.formState.isSubmitting}>{t(form.formState.isSubmitting ? 'Please wait…' : cta)}</Button>
      </form>
      <div className="auth-bottom">{mode === 'login' ? <>{t('New here?')} <Link to="/register">{t('Create an account')}</Link></> : <Link to="/login">{t(mode === 'register' ? 'Already have an account? Log in' : 'Back to log in')}</Link>}</div>
    </div>
      <aside className="auth-art"><h2>{t('Your personal workspace.')}</h2><p>{t('A place for the things you manage every day.')}</p></aside>
    </div>
  </main>
}
