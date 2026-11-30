import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
      'cloudflare:workers': fileURLToPath(new URL('./tests/unit/stubs/cloudflare-workers.ts', import.meta.url)),
    },
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
