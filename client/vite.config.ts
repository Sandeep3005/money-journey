/**
 * Vite configuration for Money Journey client
 *
 * Plugins:
 *   - @vitejs/plugin-react: JSX transform for React 19 (D-10)
 *   - @tailwindcss/vite: Tailwind CSS v4 integration (D-14)
 *
 * Dev server proxy:
 *   - /api → http://localhost:3000 (D-08, D-10)
 *   - Allows local development without Docker — Vite on :5173, Express on :3000
 *
 * Path aliases:
 *   - @/* → src/* (required by Shadcn/UI component imports)
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
});
