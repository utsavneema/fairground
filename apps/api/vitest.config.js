import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globalSetup: ['./test/global-setup.js'],
    setupFiles: ['./test/setup-env.js'],
    fileParallelism: false, // one shared test database
    testTimeout: 20000,
    hookTimeout: 30000
  }
})
