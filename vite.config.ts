import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the built page works under any address, including
  // GitHub Pages' /Js-Piercings/ folder.
  base: './',
  server: { allowedHosts: true },
  // Bundled up front. Left to be discovered mid-session, the icons arrive with their own copy
  // of React and every screen that uses one crashes until the server restarts.
  optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'zustand', 'zustand/middleware', 'lucide-react'] },
});
