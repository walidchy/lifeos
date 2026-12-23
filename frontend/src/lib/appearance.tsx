import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { textDirection, translate } from './i18n'

function readPreference(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function storePreference(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* The preference still applies to this visit. */ }
}

const darkQuery = '(prefers-color-scheme: dark)'
type Theme = 'light' | 'dark' | 'system'
type Density = 'comfortable' | 'compact'
type Appearance = {
  dark: boolean; theme: Theme; setTheme: (theme: Theme) => void; toggleTheme: () => void;
  density: Density; setDensity: (density: Density) => void;
  language: string; setLanguage: (language: string) => void; t: (text: string) => string;
}
const AppearanceContext = createContext<Appearance>({
  dark: false, theme: 'light', setTheme: () => {}, toggleTheme: () => {}, density: 'comfortable', setDensity: () => {},
  language: 'en', setLanguage: () => {}, t: text => text,
})

export function AppearanceProvider({ accountLanguage, children }: { accountLanguage?: string; children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = readPreference('lifeos.theme')
    return saved === 'dark' || saved === 'system' ? saved : 'light'
  })
  const [deviceDark, setDeviceDark] = useState(() => window.matchMedia?.(darkQuery).matches ?? false)
  const [density, setDensity] = useState<Density>(() => readPreference('lifeos.density') === 'compact' ? 'compact' : 'comfortable')
  const dark = theme === 'dark' || (theme === 'system' && deviceDark)
  const [publicLanguage, setPublicLanguage] = useState(() => readPreference('lifeos.language') ?? 'en')
  const language = accountLanguage ?? publicLanguage
  const t = useCallback((text: string) => translate(language, text), [language])
  useEffect(() => {
    const media = window.matchMedia?.(darkQuery)
    if (!media) return
    const update = () => setDeviceDark(media.matches)
    media.addEventListener('change', update)
    update()
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1326' : '#eef2f8')
    storePreference('lifeos.theme', theme)
  }, [dark, theme])
  useEffect(() => {
    document.documentElement.dataset.density = density
    storePreference('lifeos.density', density)
  }, [density])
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

  return <AppearanceContext.Provider value={{ dark, theme, setTheme, toggleTheme: () => setTheme(dark ? 'light' : 'dark'), density, setDensity, language, setLanguage, t }}>
    {children}
  </AppearanceContext.Provider>
}

export function useAppearance() {
  return useContext(AppearanceContext)
}
