import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'island.html'],
      output: { manualChunks: { three: ['three'] } },
    },
  },
})
