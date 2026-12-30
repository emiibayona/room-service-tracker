import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(),tailwindcss()],
  build: {
    target: 'safari14',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if(id.includes('/node_modules/@supabase/'))return 'supabase'
          if(id.includes('/node_modules/react/')||id.includes('/node_modules/react-dom/')||id.includes('/node_modules/scheduler/'))return 'react'
        },
      },
    },
  },
})
