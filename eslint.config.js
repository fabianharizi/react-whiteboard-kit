import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-demo']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        // The package reads `process.env.NODE_ENV` to gate dev-only diagnostics
        // (methods/validateContent.js). That's the library convention — the
        // CONSUMER's bundler inlines it, so the warning lives in their dev build
        // and drops out of production, which `import.meta.env.DEV` can't do
        // because it would be baked when this package is built. Every read is
        // guarded by `typeof process === "undefined"`, so declaring it here is
        // about the linter knowing the name, not about assuming Node.
        process: "readonly",
      },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
])
