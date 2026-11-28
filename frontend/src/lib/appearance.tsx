import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { textDirection, translate } from './i18n'

function readPreference(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function storePreference(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* The preference still applies to this visit. */ }
}

const AppearanceContext = createContext<{ dark: boolean; toggleTheme: () => void; language: string; setLanguage: (language: string) => void; t: (text: string) => string }>({
  dark: false, toggleTheme: () => {}, language: 'en', setLanguage: () => {},
  t: (text: string) => text,
})

export function AppearanceProvider({ accountLanguage, children }: { accountLanguage?: string; children: ReactNode }) {
  const [dark, setDark] = useState(() => readPreference('lifeos.theme') === 'dark')
  const [publicLanguage, setPublicLanguage] = useState(() => readPreference('lifeos.language') ?? 'en')
  const language = accountLanguage ?? publicLanguage
  const t = useCallback((text: string) => translate(language, text), [language])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    storePreference('lifeos.theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = textDirection(language)
    if (accountLanguage) {
      setPublicLanguage(accountLanguage)
      storePreference('lifeos.language', accountLanguage)
    }
  }, [language, accountLanguage])

  const setLanguage = (next: string) => {
    setPublicLanguage(next)
    storePreference('lifeos.language', next)
  }

  return <AppearanceContext.Provider value={{ dark, toggleTheme: () => setDark(value => !value), language, setLanguage, t }}>
    {children}
  </AppearanceContext.Provider>
}

export function useAppearance() {
  return useContext(AppearanceContext)
}
