import { useAppearance } from '../../lib/appearance'
import { ArrowDownLeft, ArrowUpRight, Download, Plus, Upload, Wallet } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { api, errorText, localDay, money, niceDay, num, query, saveFile, str, useData, useList, type FinanceTotals } from '../../lib/api'
import { Empty, Loading, PageHeading, Progress, QueryError } from '../../components/common'
import { Button } from '../../components/ui/button'
import { useWorkspace } from '../workspace/context'
import { RecordList } from '../records/RecordList'
import { label } from '../records/schema'
import { RelationPicker } from '../records/RelationPicker'
import './finance.css'

type Budget = { id: number; category: string; currency: string; amount_minor: number; spent_minor: number; status: 'on_track' | 'near' | 'reached' | 'over'; forecast: { amount_minor: number; elapsed_days: number; month_days: number } | null }
type Summary = { balances: Record<string, number>; monthly: FinanceTotals; previous: FinanceTotals; savings: Record<string, number>; budgets: Budget[]; categories: { currency: string; category_id: number | null; name: string; amount_minor: number }[]; upcoming: { id: number; title: string; date: string; currency: string; amount_minor: number }[]; accounts: { id: number; title: string; currency: string; balance_minor: number }[];
  report_month: string; report_through: string; series: { month: string; totals: FinanceTotals }[] }
const sections = [['Overview', ''], ['Transactions', 'transactions'], ['Accounts', 'accounts'], ['Budgets', 'budgets'], ['Subscriptions', 'subscriptions'], ['Savings goals', 'savings']]
const transactionKinds = ['income', 'expense', 'transfer']
const currencies = ['MAD', 'EUR', 'USD']

export function Finance({ page = '' }: { page?: string }) {
  const { t, user, openEditor } = useWorkspace()
  const preferred = user.preference?.currency ?? 'MAD'
  const [currency, setCurrency] = useState(preferred)
  const language = user.preference?.language ?? 'en'
  const [params, setParams] = useSearchParams()
  const selectedKind = params.get('kind') ?? ''
  const kind = transactionKinds.includes(selectedKind) ? selectedKind : ''
  const ledgerCurrency = currencies.find(code => code === params.get('currency')) ?? ''
  const category = params.get('category') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const ledger = { kind: kind || undefined, currency: ledgerCurrency || undefined, from: from || undefined, to: to || undefined,
    category_id: /^[1-9]\d*$/.test(category) ? category : undefined, uncategorized: category === 'none' ? 1 : undefined }
  function changeLedger(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const currentMonth = localDay(user.preference?.timezone ?? 'UTC').slice(0, 7)
  const month = page === '' ? params.get('month') ?? '' : ''
  const summary = useData<Summary>(query('/finance', { month }))
  const accounts = useList('/accounts?limit=1')
  const cache = useQueryClient()
  const file = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const format = (minor: number, code = currency) => money(minor, code, language)
  const data = summary.data
  const codes = [...new Set([preferred, currency, ...Object.keys(data?.balances ?? {}), ...Object.keys(data?.savings ?? {}), ...(data?.budgets ?? []).map(budget => budget.currency)])]
  const current = data?.monthly[currency] ?? { income: 0, expense: 0 }
  const previous = data?.previous[currency] ?? { income: 0, expense: 0 }
  const chart = data?.series.map(row => ({ month: row.month, name: niceDay(row.month + '-01', language, { month: 'short' }), ...(row.totals[currency] ?? { income: 0, expense: 0 }) })) ?? []
  const exportCsv = () => void saveFile('/finance/csv', 'transactions.csv').catch(error => toast.error(errorText(error)))
  const exportMonth = (month: string) => void saveFile(query('/finance/csv', { month }), 'lifeos-finance-' + month + '.csv').catch(error => toast.error(errorText(error)))
  const importCsv = async (selected?: File) => {
    if (!selected) return
    setUploading(true)
    const body = new FormData()
    body.set('file', selected)
    try { const result = await api<{ data: { imported: number; duplicate: boolean } }>('/finance/csv', 'POST', body); toast.success(result.data.duplicate ? t('This CSV was already imported.') : result.data.imported + ' ' + t('transactions imported.')); void cache.invalidateQueries({ predicate: entry => entry.queryKey[0] !== '/me' }) }
    catch (error) { toast.error(errorText(error)) } finally { setUploading(false); if (file.current) file.current.value = '' }
  }
  const addTransaction = (type: 'income' | 'expense') => openEditor({ resource: 'transactions', defaults: { kind: type } })
  return <>
    <PageHeading title={t('Finance')} description={t('Track accounts, spending, and savings in your own currencies.')} actions={page === 'transactions' ? <><input className="sr-only" tabIndex={-1} ref={file} type="file" accept=".csv,text/csv" onChange={e => void importCsv(e.target.files?.[0])} /><Button variant="outline" disabled={uploading} onClick={() => file.current?.click()}><Upload size={16} /> {uploading ? t('Importing…') : t('Import CSV')}</Button><Button variant="outline" onClick={exportCsv}><Download size={16} /> {t('Export all transactions')}</Button></> : page === '' && accounts.isSuccess && (accounts.data.data.length ? <>
      <Button variant="outline" onClick={() => addTransaction('income')}><ArrowDownLeft size={16} /> {t('Add income')}</Button>
      <Button onClick={() => addTransaction('expense')}><Plus size={17} /> {t('Add expense')}</Button>
    </> : <Button onClick={() => openEditor({ resource: 'accounts' })}><Plus size={17} /> {t('Add account')}</Button>)} />
    <nav className="tabs subnav" aria-label={t('Finance')}>{sections.map(([name, slug]) => <NavLink end key={slug} to={'/finance' + (slug ? '/' + slug : '')}>{t(name)}</NavLink>)}</nav>
    {page === '' && <div className="filter-line">
      <label>{t('Report month')} <input type="month" value={month || currentMonth} max={currentMonth} onChange={event => setParams(event.target.value ? { month: event.target.value } : {})} /></label>
      <label>{t('Currency')} <select value={currency} onChange={e => setCurrency(e.target.value)}>{codes.map(code => <option key={code}>{code}</option>)}</select></label>
      <Button size="sm" variant="outline" disabled={!data} onClick={() => { if (data) exportMonth(data.report_month) }}><Download size={16} /> {t('Export month CSV')}</Button>
      {data && <span className="muted">{t('Report through')} {niceDay(data.report_through, language, { dateStyle: 'medium' })}</span>}
    </div>}
    {page === '' ? summary.isPending ? <Loading count={5} /> : summary.isError ? <QueryError error={summary.error} retry={() => void summary.refetch()} /> : <>
      <div className="stat-grid finance-stats">
        {[[Wallet, 'Current balance', data?.balances[currency] ?? 0, 'sky'], [ArrowDownLeft, 'Income', current.income, 'leaf'], [ArrowUpRight, 'Expenses', current.expense, 'clay'], [Wallet, 'Savings', data?.savings[currency] ?? 0, 'ochre']].map(([Icon, name, value, tone]) => {
          const Glyph = Icon as typeof Wallet
          return <div className="stat-card" key={String(name)}><span className={'tile-icon tone-' + tone}><Glyph size={18} /></span><span className="stat-label">{t(String(name))}</span><strong>{format(Number(value))}</strong></div>
        })}
      </div>
      <div className="dashboard-grid finance-overview-grid">
        <section className="panel padded"><h2>{t('Income and expenses over six months')}</h2>
          {chart.some(row => row.income || row.expense) ? <>
            <p className="muted">{t('Spending change from previous month')} <strong>{format(current.expense - previous.expense)}</strong></p>
            <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="name" axisLine={false} tickLine={false} /><YAxis tickFormatter={value => String(Number(value) / 100)} width={62} /><Tooltip formatter={value => format(Number(value))} /><Bar dataKey="income" name={t('Income')} fill="var(--chart-in)" radius={[5, 5, 0, 0]} /><Bar dataKey="expense" name={t('Expenses')} fill="var(--chart-out)" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>
            <details className="finance-data"><summary>{t('View chart data')}</summary><table><thead><tr><th scope="col">{t('Month')}</th><th scope="col">{t('Income')}</th><th scope="col">{t('Expenses')}</th></tr></thead><tbody>{chart.map(row => <tr key={row.month}><th scope="row">{niceDay(row.month + '-01', language, { month: 'short', year: 'numeric' })}</th><td>{format(row.income)}</td><td>{format(row.expense)}</td></tr>)}</tbody></table></details>
          </> : <Empty title={t('No monthly activity yet')} description={t('Add a transaction to compare income and expenses.')} />}
        </section>
        <section className="panel padded"><h2>{t('Spending by category')}</h2>{data?.categories.some(row => row.currency === currency) ? <ul className="dashboard-list progress-list">{data.categories.filter(row => row.currency === currency).sort((a, b) => b.amount_minor - a.amount_minor).map(row => <li key={row.category_id ?? 'none'}><div><Link className="finance-category-link" to={query('/finance/transactions', { kind: 'expense', currency, from: data.report_month + '-01', to: data.report_through, category: row.category_id ?? 'none' })}>{row.category_id === null ? t('Uncategorized') : row.name} <ArrowUpRight size={14} aria-hidden="true" /></Link><Progress value={row.amount_minor / current.expense * 100} label={row.name} /></div><strong>{format(row.amount_minor)}</strong></li>)}</ul> : <Empty title={t('No expenses in this report month')} />}</section>
        <section className="panel padded"><h2>{t('Budget utilization')}</h2><BudgetList budgets={data?.budgets.filter(row => row.currency === currency) ?? []} /></section>
        <section className="panel padded"><h2>{t('Upcoming recurring expenses')}</h2>{data?.upcoming.filter(row => row.currency === currency).length ? <ul className="dashboard-list">{data.upcoming.filter(row => row.currency === currency).map(row => <li key={row.id + row.date}><span className="date-chip">{niceDay(row.date, language)}</span><span className="item-title">{row.title}</span><strong>{format(row.amount_minor)}</strong></li>)}</ul> : <Empty title={t('No recurring expenses coming up')} />}</section>
      </div>
    </> : <>
      {['accounts', 'budgets'].includes(page) && summary.isError && <QueryError error={summary.error} retry={() => void summary.refetch()} />}
      {page === 'budgets' && !!data?.budgets.length && <section className="panel padded section-gap"><h2>{t('This month’s budgets')}</h2><BudgetList budgets={data.budgets} /></section>}
      {page === 'transactions' && accounts.isSuccess && !accounts.data.data.length && <section className="panel section-gap"><Empty icon={Wallet} title={t('Add an account first')} description={t('Transactions belong to a cash or bank account.')} action={<Button onClick={() => openEditor({ resource: 'accounts' })}><Plus size={16} /> {t('Add account')}</Button>} /></section>}
      {page === 'transactions' && <div className="filter-line finance-ledger-filters">
        <label>{t('Transaction type')} <select aria-label={t('Transaction type')} value={kind} onChange={event => changeLedger('kind', event.target.value)}><option value="">{t('All types')}</option>{transactionKinds.map(type => <option key={type} value={type}>{t(label(type))}</option>)}</select></label>
        <label>{t('Currency')} <select aria-label={t('Currency')} value={ledgerCurrency} onChange={event => changeLedger('currency', event.target.value)}><option value="">{t('All currencies')}</option>{currencies.map(code => <option key={code}>{code}</option>)}</select></label>
        <label>{t('Start date')} <input type="date" value={from} max={to || undefined} onChange={event => changeLedger('from', event.target.value)} /></label>
        <label>{t('End date')} <input type="date" value={to} min={from || undefined} onChange={event => changeLedger('to', event.target.value)} /></label>
        {category === 'none' ? <Button variant="outline" size="sm" onClick={() => changeLedger('category', '')}>{t('Uncategorized')} ×</Button> : <RelationPicker resource="categories" module="finance" label="Category" emptyLabel="All categories" value={category} change={value => changeLedger('category', value)} />}
        {Object.values(ledger).some(Boolean) && <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>{t('Clear filters')}</Button>}
      </div>}
      <RecordList key={page + ':' + JSON.stringify(ledger)} resource={page} fixed={page === 'transactions' ? ledger : {}} search={page !== 'budgets'} rowContent={row => {
        const code = str(row, 'currency')
        const date = str(row, 'occurred_on') || str(row, 'month_on') || str(row, 'due_on')
        const destination = str(row, 'destination_title')
        const utilization = data?.budgets.find(item => item.id === row.id)
        const balance = data?.accounts.find(item => item.id === row.id)?.balance_minor
        const rowName = page === 'budgets' ? str(row, 'category_title') || t('Budget') : str(row, 'title')
        const amount = page === 'accounts' ? balance : page === 'savings' ? num(row, 'saved_minor') : num(row, 'amount_minor')
        const amountLabel = amount == null ? t(summary.isPending ? 'Loading balance…' : 'Balance unavailable') : code ? format(amount, code) : t('Currency unavailable')
        const displayedDate = date && (page === 'subscriptions' ? t('First charge') + ' ' : '') + niceDay(date, language, page === 'budgets' ? { month: 'short', year: 'numeric' } : undefined)
        const schedule = page === 'subscriptions' ? [t(label(str(row, 'recurrence'))), t(row.active ? 'Active' : 'Paused')] : []
        return <><span className="record-title">{String(rowName)} <span className={amount == null ? 'muted small' : 'inline-amount' + (page === 'transactions' ? ' is-' + str(row, 'kind') : '')}>{amountLabel}</span></span><span className="record-meta">{[displayedDate, row.kind && t(label(str(row, 'kind'))), str(row, 'account_title'), destination && t('To') + ' ' + destination, ...schedule, page === 'savings' && t('of') + ' ' + format(num(row, 'target_minor'), code), utilization && format(utilization.spent_minor, code) + ' ' + t('spent')].filter(Boolean).join(' · ')}</span>{page === 'savings' && <Progress label={str(row, 'title')} value={100 * num(row, 'saved_minor') / num(row, 'target_minor')} />}</>
      }} />
    </>}
  </>
}

function BudgetList({ budgets }: { budgets: Budget[] }) {
  const { t } = useAppearance()

  const { user } = useWorkspace()
  if (!budgets.length) return <Empty title={t('No budgets set for this month')} />
  const status = { on_track: '', near: 'Near budget limit', reached: 'Budget limit reached', over: 'Over budget' }
  return <>
    <ul className="dashboard-list progress-list">{budgets.map(budget => <li key={budget.id}><div><strong>{budget.category}</strong>{status[budget.status] && <span className="record-meta">{t(status[budget.status])}</span>}
      <Progress label={budget.category} value={budget.spent_minor / budget.amount_minor * 100} />
      {budget.forecast && <span className={'record-meta' + (budget.forecast.amount_minor > budget.amount_minor ? ' negative' : '')}>{t('Projected month-end spending')} {money(budget.forecast.amount_minor, budget.currency, user.preference?.language)}</span>}</div>
      <span className="small">{money(budget.spent_minor, budget.currency, user.preference?.language)} / {money(budget.amount_minor, budget.currency, user.preference?.language)}</span></li>)}</ul>
    {budgets.some(budget => budget.forecast) && <details className="finance-data"><summary>{t('How the forecast is calculated')}</summary><p className="muted small">{t('Spending so far is divided by elapsed calendar days, including today, and multiplied by the days in the month. The estimate assumes the same pace and does not include future entries.')}</p></details>}
  </>
}
