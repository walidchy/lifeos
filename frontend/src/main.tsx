import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { App } from './App'
import { shouldRetryRead } from './lib/api'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: shouldRetryRead, retryDelay: attempt => Math.min(4000, 450 * 2 ** attempt) + Math.random() * 250 }, mutations: { retry: false } } })
window.addEventListener('lifeos:session-expired', () => { client.clear(); client.setQueryData(['/me'], null) })
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter><Toaster position="bottom-right" richColors /></QueryClientProvider></StrictMode>)
