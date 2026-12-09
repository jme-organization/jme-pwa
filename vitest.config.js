import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/utils/**'],
      reporter: ['text', 'lcov'],
      // piso = cobertura medida hoje, arredondada para baixo; sobe a cada fase (meta 80% do código)
      thresholds: { lines: 97, statements: 96, functions: 92, branches: 88 },
    },
  },
})
