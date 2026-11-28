import { useEffect, useRef, useState } from 'react'
import { Download, RefreshCw, WifiOff } from 'lucide-react'
import { useAppearance } from '../lib/appearance'
import { Button } from './ui/button'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

export function PwaStatus() {
  const { t } = useAppearance()
  const [online, setOnline] = useState(() => navigator.onLine)
  const [install, setInstall] = useState<InstallPrompt>()
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const [changed, setChanged] = useState(false)
  const [installFailed, setInstallFailed] = useState(false)
  const reloadRequested = useRef(false)

  useEffect(() => {
    function connection() { setOnline(navigator.onLine) }
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    return () => {
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
    }
  }, [])

  useEffect(() => {
    if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return
    const workers = navigator.serviceWorker
    let enabled = true
    let hadController = !!workers.controller
    let registration: ServiceWorkerRegistration | undefined
    let installing: ServiceWorker | null | undefined

    function offer(event: Event) {
      event.preventDefault()
      setInstall(event as InstallPrompt)
      setInstallFailed(false)
    }
    function installed() { setInstall(undefined); setInstallFailed(false) }
    function inspect() {
      if (installing?.state === 'installed' && workers.controller) setWaiting(installing)
    }
    function found() {
      installing?.removeEventListener('statechange', inspect)
      installing = registration?.installing
      installing?.addEventListener('statechange', inspect)
      inspect()
    }
    function controllerChanged() {
      if (reloadRequested.current) {
        window.location.reload()
        return
      }
      if (hadController) {
        setWaiting(null)
        setChanged(true)
      }
      hadController = !!workers.controller
    }

    window.addEventListener('beforeinstallprompt', offer)
    window.addEventListener('appinstalled', installed)
    workers.addEventListener('controllerchange', controllerChanged)
    void workers.register('/sw.js', { updateViaCache: 'none' }).then(result => {
      if (!enabled) return
      registration = result
      setWaiting(result.waiting)
      registration.addEventListener('updatefound', found)
      found()
    }).catch(error => console.warn('LifeOS service worker could not register.', error))

    return () => {
      enabled = false
      installing?.removeEventListener('statechange', inspect)
      registration?.removeEventListener('updatefound', found)
      window.removeEventListener('beforeinstallprompt', offer)
      window.removeEventListener('appinstalled', installed)
      workers.removeEventListener('controllerchange', controllerChanged)
    }
  }, [])

  if (!online) return <div className="pwa-notice" role="status"><WifiOff size={16} /> {t('Offline. Reconnect to load and save records.')}</div>
  if (waiting || changed) return <div className="pwa-notice">
    <span role="status">{t('A LifeOS update is ready.')}</span>
    <Button size="sm" variant="outline" onClick={() => {
      if (!waiting) { window.location.reload(); return }
      reloadRequested.current = true
      waiting.postMessage('activate-lifeos-update')
    }}><RefreshCw size={15} /> {t('Reload to update')}</Button>
  </div>
  if (installFailed) return <div className="pwa-notice">
    <span role="status">{t('Use your browser menu to install LifeOS.')}</span>
    <Button size="sm" variant="ghost" onClick={() => setInstallFailed(false)}>{t('Close')}</Button>
  </div>
  if (!install) return null
  return <div className="pwa-notice">
    <Button size="sm" variant="outline" onClick={() => {
      setInstall(undefined)
      void install.prompt().catch(() => setInstallFailed(true))
    }}><Download size={16} /> {t('Install LifeOS')}</Button>
    <Button size="sm" variant="ghost" onClick={() => setInstall(undefined)}>{t('Not now')}</Button>
  </div>
}
