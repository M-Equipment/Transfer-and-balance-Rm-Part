import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// Vite config — https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'), // 👈 ใช้ import.meta.dirname แก้เตือน Warning
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3001,          // 👈 เปลี่ยนพอร์ตหลักเป็น 3001
    strictPort: true,    // 👈 บังคับใช้พอร์ต 3001 เท่านั้น (ถ้าโดนชนจะไม่แอบสลับพอร์ตเอง)
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
    },
  },
})