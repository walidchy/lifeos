import { useEffect, useRef, type ReactNode } from 'react'
import type { AnimationItem } from 'lottie-web'

const assets = {
  checkmark: { file: 'looply-checkmark.json', viewBox: '255 325 590 425' },
  spinner: { file: 'simple-spinner.json', viewBox: '112 112 288 288' },
}

export function LottieMotion({ asset, size, fallback, loop = false, delay = 0 }: {
  asset: keyof typeof assets
  size: number
  fallback: ReactNode
  loop?: boolean
  delay?: number
}) {
  const target = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const container = target.current!
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const { file, viewBox } = assets[asset]
    let stop = () => {}

    function sync() {
      stop()
      if (preference.matches) return
      const controller = new AbortController()
      let animation: AnimationItem | undefined
      const start = window.setTimeout(async () => {
        try {
          const [{ default: player }, response] = await Promise.all([
            import('lottie-web/build/player/lottie_light.js'),
            fetch('/animations/' + file, { signal: controller.signal }),
          ])
          if (!response.ok) return
          const animationData = await response.json() as { layers: { ty: number }[] }
          if (controller.signal.aborted) return
          // Remove the original white solid layer from the checkmark.
          if (asset === 'checkmark') animationData.layers = animationData.layers.filter(layer => layer.ty !== 1)
          animation = player.loadAnimation({
            container,
            renderer: 'svg',
            rendererSettings: { viewBoxSize: viewBox },
            loop,
            autoplay: true,
            animationData,
          })
          animation.addEventListener('DOMLoaded', () => { container.dataset.ready = '' })
          animation.addEventListener('error', () => { delete container.dataset.ready })
        } catch { /* Keep the static icon if playback is unavailable. */ }
      }, delay)
      stop = () => {
        window.clearTimeout(start)
        controller.abort()
        animation?.destroy()
        delete container.dataset.ready
      }
    }

    preference.addEventListener('change', sync)
    sync()
    return () => { preference.removeEventListener('change', sync); stop() }
  }, [asset, delay, loop])

  return <span className={'lottie-motion lottie-' + asset} style={{ width: size, height: size }} aria-hidden="true">
    <span ref={target} className="lottie-player" />
    <span className="lottie-fallback">{fallback}</span>
  </span>
}
