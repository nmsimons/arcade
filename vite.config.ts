import { defineConfig, loadEnv, normalizePath, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { version } from './package.json'
import { devLevelsPlugin } from './scripts/dev-levels.ts'
import { devStressLevelsPlugin } from './scripts/dev-stress-levels.ts'
import { devMusicPlugin } from './scripts/dev-music.ts'
import { devStoryPlugin } from './scripts/dev-story.ts'
import { checkedStory } from './src/games/chopperValley/story/validate.ts'

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const chopper = mode === 'chopper-valley'
  const desktop = mode === 'desktop' || chopper
  const outDir = chopper ? 'desktop/renderer-chopper-valley' : desktop ? 'desktop/renderer' : 'dist/web'
  return {
    plugins: [react(), devStressLevelsPlugin(), ...(desktop ? [] : [devLevelsPlugin(), devMusicPlugin(), devStoryPlugin()]), ...(desktop ? [{
      name: 'desktop-entry',
      transformIndexHtml: { order: 'pre' as const, handler(html: string) {
        if (!chopper) return html.replace('/src/main.tsx', '/src/main.desktop.tsx')
        return html.replace('/src/main.tsx', '/src/main.chopper.tsx')
          .replace(/<title>.*?<\/title>/, '<title>Chopper Valley</title>')
          .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="/icon.png" />')
          .replace(/<meta name="description"[^>]*>/, '')
      } },
      generateBundle() {
        if (!chopper) return
        this.emitFile({ type: 'asset', fileName: 'icon.png', source: readFileSync(resolve('release/products/chopper-valley/icon.png')) })
        for (const fileName of ['stories/blackwood.json', 'covers/chopper-valley.webp', 'archivo-latin.woff2', 'licenses/Archivo-LICENSE.txt']) {
          this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve('public', fileName)) })
        }
      },
    } satisfies Plugin] : []), {
      name: 'validated-blackwood-story', apply: 'build',
      buildStart() {
        const path = resolve('public/stories/blackwood.json')
        this.addWatchFile(path)
        checkedStory(JSON.parse(readFileSync(path, 'utf8')))
      },
    }, {
      // Give the title the built module URLs without importing or evaluating
      // the flight simulation. The map and its shared code can be separate chunks.
      name: 'chopper-valley-preload', apply: 'build',
      transformIndexHtml(_, { bundle, path }) {
        if (!bundle || path !== '/index.html') return
        const maps = normalizePath(resolve('src/games/chopperValley/Dispatch.tsx'))
        const simulation = normalizePath(resolve('src/games/chopperValley/valley.ts'))
        return Object.values(bundle).flatMap(chunk =>
          chunk.type === 'chunk' && (chunk.modules[maps] || chunk.modules[simulation])
            ? [{ tag: 'meta', attrs: { name: 'chopper-valley-module', content: chunk.fileName } }]
            : [],
        )
      },
    }, {
      name: 'validated-level-assets', apply: 'build',
      // Direct `vite build` must enforce the same boundary as npm's prebuild.
      buildStart() { if (!chopper) execFileSync(process.execPath, [resolve('scripts/jumping-levels.mjs'), 'check'], { stdio: 'inherit' }) },
    }],
    // shadcn/ui components import through @/ (tsconfig.app.json paths).
    resolve: { alias: { '@': resolve('src') } },
    build: { outDir, copyPublicDir: !chopper, manifest: true, rollupOptions: { input: desktop ? resolve('index.html') : { main: resolve('index.html'), auth: resolve('auth-redirect.html'), downloads: resolve('downloads/index.html') } } },
    base: desktop ? '/' : env.VITE_BASE ?? '/',
    // Output from other checkouts and concurrent builds can reload a paused game.
    server: { watch: { ignored: [
      '**/.local/**', '**/.tmp/**', '**/native/**/target/**',
      '**/.claude/worktrees/**', '**/desktop/renderer*/**', '**/desktop/out/**',
    ] } },
    // Browser OAuth clients are configured only for the browser entry point.
    define: {
      'import.meta.env.SITE_VERSION': JSON.stringify(desktop ? '' : `${version}-${command === 'serve' ? 'dev' : 'preview'}`),
      ...(desktop && Object.fromEntries(['VITE_GOOGLE_CLIENT_ID', 'VITE_GOOGLE_PICKER_API_KEY', 'VITE_GOOGLE_PROJECT_NUMBER', 'VITE_MICROSOFT_CLIENT_ID'].map(key => [`import.meta.env.${key}`, JSON.stringify('')]))),
    },
    preview: { headers: isPreview ? JSON.parse(readFileSync(resolve('public/staticwebapp.config.json'), 'utf8')).globalHeaders : undefined },
  }
})
