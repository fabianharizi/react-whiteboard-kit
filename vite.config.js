// `defineConfig` comes from vitest/config rather than vite so the `test` block
// is recognised; it re-exports Vite's own, so the build side is unaffected.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Two builds from one config:
//
//   npm run build        the LIBRARY (what gets published): dist/
//   npm run build:demo   the demo app in index.html: dist-demo/
//
// The dev server is the demo either way; `build.lib` only affects `vite build`.

// Everything a consumer already has, or must share a single copy of: React
// above all (two Reacts break hooks), and the icon set, which is a real
// dependency so their bundler can dedupe and tree-shake it. Matched by prefix
// so subpaths like `react/jsx-runtime` stay external too.
const EXTERNAL = [/^react($|\/)/, /^react-dom($|\/)/, /^lucide-react($|\/)/]

export default defineConfig(({ mode }) => ({
  plugins: [react()],

  // A GitHub Pages project site is served from /<repo>/, not the domain root,
  // so the Pages workflow passes DEMO_BASE. Read from the environment rather
  // than hardcoded so a local `build:demo` + `preview` still works at /.
  base: mode === 'demo' ? (process.env.DEMO_BASE ?? '/') : '/',

  build: mode === 'demo'
    ? { outDir: 'dist-demo' }
    : {
        lib: {
          entry: 'src/index.js',
          // ESM for every modern bundler, CJS for the tools that still
          // require() (older Jest setups, some SSR pipelines). Cheap to emit.
          formats: ['es', 'cjs'],
          fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
          // The documented import is `react-whiteboard-kit/style.css`. Without
          // this the sheet is named after `fileName` and comes out index.css
          // (verified in Phase 4 step 13).
          cssFileName: 'style',
        },
        rolldownOptions: { external: EXTERNAL },
        outDir: 'dist',
        // The demo's public/ assets (favicon etc.) aren't part of the package.
        copyPublicDir: false,
        sourcemap: true,
      },

  // The suite renders components to static markup and tests pure modules, so
  // `node` rather than jsdom. Tests sit next to the module they cover and are
  // never imported by src, so neither build picks them up.
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
}))
