import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/ and https://vitest.dev/config/
export default defineConfig({
  plugins: [react()],
  // ONNX Runtime (Piper voice) finds its .wasm via explicit URLs; pre-bundling would break that.
  optimizeDeps: { exclude: ['onnxruntime-web', '@mintplex-labs/piper-tts-web'] },
  // The Piper worker loads its runtime lazily (code splitting), which needs ES-module workers.
  worker: { format: 'es' },
  server: {
    // In 'api' mode the app calls /api/... on its own origin; forward that to the backend.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  test: {
    // Logic tests run in plain Node; add a DOM environment once component tests need one.
    environment: 'node',
  },
})
