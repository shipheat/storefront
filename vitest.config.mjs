/// <reference types="vite-plus/test" />
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineProject } from 'vite-plus'

export default defineProject({
  plugins: [react()],
  test: {
    name: 'checkout',
    root: './src',
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['../vitest.setup.js'],
    include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/coverage/**',
      '**/test/__fixtures__/**',
      '**/.{idea,git,cache,output,temp}/**',
      '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build}.config.*',
      '**/tests/**',
    ],
    pool: 'forks',
  },
  resolve: {
    alias: {
      '@routes': path.resolve('./src/app/[lang]'),
      '@app': path.resolve('./src/app'),
      '@': path.resolve('./src'),
      '~': path.resolve('./'),
    },
  },
  css: {
    postcss: {
      plugins: { '@tailwindcss/postcss': {} },
    },
  },
})
