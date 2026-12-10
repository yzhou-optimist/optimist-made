import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // relative asset paths, so the build works from any sub-folder (GitHub Pages serves it under /<repo>/)
  base: './',
  // three.js alone is about 700 kB minified; one chunk is fine for a single-page showcase
  build: { chunkSizeWarningLimit: 1400 },
  test: {
    environment: 'node',
  },
});
