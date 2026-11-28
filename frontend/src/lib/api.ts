import { useQuery } from '@tanstack/react-query'
import { translate } from './i18n'

export type Row = { id: number; [key: string]: unknown }
export type Preference = {
  preferred_name?: string; language: 'en' | 'fr'; timezone: string; currency: string; intentions?: string;
  modules: string[] | null; widgets: string[] | null; onboarded: boolean; grading_scale: number | string;
  quiet_start?: string; quiet_end?: string; reminders_enabled: boolean; email_notifications: boolean;
}
export type User = { id: number; name: string; email: string; preference: Preference | null }
export type Page<T> = { data: T[]; meta?: { current_page: number; last_page: number }; current_page?: number; last_page?: number }
export type CalendarItem = { uid: string; id: number; title: string; source: string; starts_at: string; ends_at: string | null; local_date: string; local_end: string | null; all_day: boolean; color: string | null; completed: boolean; projected?: boolean; course_title?: string | null; location?: string | null }
export type FinanceTotals = Record<string, { income: number; expense: number }>
export type Habit = Row & { title: string; target: number; date: string; scheduled_today: boolean; today_value: number | null; today_done: boolean; current_streak: number; best_streak: number; week: { done: number; scheduled: number }; month: { done: number; scheduled: number }; heatmap: Record<string, number>; completed_dates: string[]; editable_dates: string[] }

const base = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '')
export class ApiError extends Error {
  constructor(public status: number, message: string, public errors?: Record<string, string[]>) { super(message) }
}

let initializing: Promise<Response> | undefined
async function csrf() {
  if (!initializing) initializing = fetch(base + '/sanctum/csrf-cookie', { credentials: 'include', headers: { Accept: 'application/json' } }).finally(() => { initializing = undefined })
  const response = await initializing
  if (!response.ok) throw new ApiError(response.status, 'Could not establish a secure session.')
}
function token() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

export async function api<T>(path: string, method = 'GET', body?: unknown, download = false): Promise<T> {
  const write = method !== 'GET'
  const signIn = ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password'].includes(path)
  if (write && (signIn || !token())) await csrf()
  const request = () => fetch(base + '/api/v1' + path, {
    method, credentials: 'include',
    headers: { Accept: 'application/json', 'Accept-Language': document.documentElement.lang || 'en', ...(write ? { 'X-XSRF-TOKEN': token() } : {}), ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  })
  let response = await request()
  if (response.status === 419 && write) { await csrf(); response = await request() }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (response.status === 401 && path !== '/me') window.dispatchEvent(new Event('lifeos:session-expired'))
    const message = Object.values<string[]>(data.errors ?? {}).flat()[0] ?? data.message ?? 'Unable to reach LifeOS. Try again.'
    throw new ApiError(response.status, message, data.errors)
  }
  if (download) return await response.blob() as T
  if (response.status === 204) return undefined as T
  return await response.json() as T
}
export function useData<T>(path: string, enabled = true) {
  return useQuery({ queryKey: [path], queryFn: async () => (await api<{ data: T }>(path)).data, enabled })
}
export function useList<T = Row>(path: string, enabled = true) {
  return useQuery({ queryKey: [path], queryFn: () => api<Page<T>>(path), enabled })
}
export async function saveFile(path: string, name: string) {
  const file = await api<Blob>(path, 'GET', undefined, true)
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const str = (row: Row, key: string) => row[key] == null ? '' : String(row[key])
export const num = (row: Row, key: string) => Number(row[key] ?? 0)
export const money = (minor: number, currency: string, language = 'en') => new Intl.NumberFormat(language, { style: 'currency', currency }).format(minor / 100)
export const localDay = (zone: string, date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
export const toDate = (day: string) => new Date(day.slice(0, 10) + 'T12:00:00Z')
export const niceDay = (day: string, language = 'en', options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }).format(toDate(day))
export function shiftDay(day: string, amount: number) {
  const date = toDate(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
export const startOfWeek = (day: string) => shiftDay(day, -((toDate(day).getUTCDay() + 6) % 7))
export function query(path: string, values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)) })
  return path + (params.size ? '?' + params.toString() : '')
}
export function errorText(error: unknown) { return translate(document.documentElement.lang, error instanceof Error ? error.message : 'Something went wrong.') }
