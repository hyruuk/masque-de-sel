// Relative base and a single script, so the build also runs when hosted as an artifact.
import { existsSync, readdirSync } from 'node:fs'
const scenes = existsSync('public/scenes') ? readdirSync('public/scenes').filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)) : []
export default {
  define: { __SCENES__: JSON.stringify(scenes) }, // the paintings that exist, so that a missing one is never asked for
  base: './',
  build: { minify: false, modulePreload: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true, entryFileNames: 'assets/game.js' } } },
}
