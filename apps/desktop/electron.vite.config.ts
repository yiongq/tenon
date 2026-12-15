import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { licensePlugin } from './packaging/license-policy.mjs'

// Workspace packages are bundled into main/preload: a packaged app has no node_modules
// next to out/, so a bare `import ... from '@tenon-app/kernel'` would fail there.
const workspaceDeps = ['@tenon-app/kernel', '@tenon-app/contracts', '@cfworker/json-schema']

// electron-vite 5's version table stops at Electron 39. Electron 44.4.1 embeds
// Node 24.21 / Chrome 152; revisit these targets on every Electron major bump.
const nodeTarget = 'node24'
const chromeTarget = 'chrome152'

// The browser entry uses document.createElement. Use the package's DOM-free decoder
// for both Streamdown and the module worker (also during Vite dependency optimization).
const remark = createRequire(import.meta.resolve('streamdown')).resolve('remark-parse')
const markdown = createRequire(remark).resolve('mdast-util-from-markdown')
const decoder = createRequire(markdown).resolve('decode-named-character-reference')

export default defineConfig({
  main: {
    plugins: [licensePlugin('main')],
    build: {
      externalizeDeps: { exclude: workspaceDeps },
      target: nodeTarget,
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') },
      },
    },
  },
  preload: {
    plugins: [licensePlugin('preload')],
    build: {
      // A sandboxed preload can only require 'electron' and a few built-ins, so every
      // dependency (contracts, zod) must be bundled into it.
      externalizeDeps: false,
      target: nodeTarget,
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/preload/index.ts') },
        // sandbox: true preloads run as plain scripts; an ESM preload never loads.
        output: { format: 'cjs' },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    worker: { format: 'es' },
    resolve: {
      alias: {
        'decode-named-character-reference': decoder,
        '@': resolve(__dirname, 'src/renderer/src'),
        '@renderer': resolve(__dirname, 'src/renderer/src'),
      },
    },
    build: {
      target: chromeTarget,
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/renderer/index.html') },
      },
    },
    plugins: [react(), tailwindcss(), licensePlugin('renderer')],
  },
})
