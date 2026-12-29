import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { standIn } from './dev/stand-in.ts';

export default defineConfig({
  plugins: [react(), standIn()],
  test: { include: ['src/**/*.test.ts'] },
});
