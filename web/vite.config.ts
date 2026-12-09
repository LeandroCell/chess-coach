import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/ and https://vitest.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // Logic tests run in plain Node; add a DOM environment once component tests need one.
    environment: 'node',
  },
})
