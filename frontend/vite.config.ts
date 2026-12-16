import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Speed: split heavy chart/PDF vendors out of the main chunk.
        manualChunks: (id: string) =>
          id.includes("node_modules/recharts") || id.includes("node_modules/recharts/")
            ? "charts"
            : id.includes("node_modules/react-pdf") || id.includes("node_modules/pdfjs-dist")
              ? "pdf"
              : undefined,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
