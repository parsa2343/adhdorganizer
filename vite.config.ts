import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base ensures the built app works cleanly on GitHub Pages
// (e.g. https://<user>.github.io/adhdorganizer/) as well as local previews.
export default defineConfig({
  base: './',
  plugins: [react()],
})
