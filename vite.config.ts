import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';

// In development, `npm run server` runs the API on port 3000 and Vite forwards /api to it.
export default defineConfig({
  base: '/',
  plugins: [stylex.vite(), react()],
  server: {proxy: {'/api': {target: 'http://localhost:3000', changeOrigin: false}}},
});
