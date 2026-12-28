import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {gameOptions} from './gameOptions.ts'

// The native bridge independently checks each write against this packaged
// catalog. Never take a filename, key or stored value directly from the web UI.
const options={
  name:'android-settings',
  generateBundle() {
    for(const n of [1,2,3]) {
      const game=JSON.parse(readFileSync(resolve('../games/rac'+n+'.json'),'utf8'))
      this.emitFile({type:'asset',fileName:'options'+n+'.json',source:JSON.stringify({
        settings:gameOptions(game),files:game.settingsFiles??{}
      })})
    }
  }
}
export default defineConfig({
  root: resolve('web'), plugins: [react(),options],
  build: {outDir: resolve('app/build/bundle/assets/web'), emptyOutDir: true},
})
