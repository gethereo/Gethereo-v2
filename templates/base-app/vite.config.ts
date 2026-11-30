import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // One bundle, so the preview can be packed into a single file; also lets the preview server accept any host.
  build: { rollupOptions: { output: { inlineDynamicImports: true } } },
})
