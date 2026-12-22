import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.CAPACITOR_BUILD === '1' ? './' : '/crease-auction/',
  plugins: [react()],
})
