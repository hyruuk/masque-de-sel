// Relative base and a single script, so the build also runs when hosted as an artifact.
export default {
  base: './',
  build: { minify: false, modulePreload: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true, entryFileNames: 'assets/game.js' } } },
}
