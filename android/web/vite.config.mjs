import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
export default defineConfig({
  root: resolve('web'), plugins: [react()],
  build: {outDir: resolve('app/build/bundle/assets/web'), emptyOutDir: true},
})
