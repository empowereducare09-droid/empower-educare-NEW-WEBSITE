import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['server/tests/**/*.test.ts', 'src/admin/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'dist', 'dist-server'],
    globals: false,
    clearMocks: true,
    restoreMocks: true,
  },
});
