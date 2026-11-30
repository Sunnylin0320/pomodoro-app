import { defineConfig } from 'vitest/config'

// One test run for the whole repository. Each app and package is its own
// project, so the web app's tests use its Vite config and shared tests use none.
export default defineConfig({
  test: {
    projects: ['apps/*', 'packages/*'],
  },
})
