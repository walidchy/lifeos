import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function lifeosWorker(): Plugin {
  const publicFiles = ['offline.html', 'manifest.webmanifest', 'lifeos.svg', 'favicon.ico', 'pwa-192.png', 'pwa-512.png', 'apple-touch-icon.png', 'appearance-init.js', 'fonts/figtree.woff2', 'fonts/gabarito.woff2']
  return {
    name: 'lifeos-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const worker = readFileSync(new URL('./pwa-worker.js', import.meta.url), 'utf8')
      const assets = Object.keys(bundle).filter(name => /^assets\/.*\.(?:js|css|woff2?)$/.test(name)).sort()
      const version = createHash('sha256').update(worker).update(assets.join('\n'))
      for (const file of publicFiles) version.update(readFileSync(new URL('./public/' + file, import.meta.url)))
      const precache = publicFiles.map(file => '/' + file)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: 'const CACHE_NAME = ' + JSON.stringify('lifeos-static-' + version.digest('hex').slice(0, 16)) + ';\n' +
          'const PUBLIC_FILES = ' + JSON.stringify(precache) + ';\n' +
          'const STATIC_FILES = new Set([...PUBLIC_FILES, ...' + JSON.stringify(assets.map(asset => '/' + asset)) + ']);\n' + worker,
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), lifeosWorker()],
  // React changes rarely. In its own file it stays in the browser cache when the app is updated.
  build: { rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'] } } } },
  server: {
    proxy: {
      '/api': `http://127.0.0.1:${process.env.LIFEOS_API_PORT ?? '8000'}`,
      '/sanctum': `http://127.0.0.1:${process.env.LIFEOS_API_PORT ?? '8000'}`,
    },
  },
})
