import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { standInServer } from './dev/stand-in-server.ts';

// Without API_URL, "npm run dev" uses the stand-in. With it, the requests go to the real server.
const server = process.env.API_URL;

export default defineConfig({
  plugins: [react(), ...(server ? [] : [standInServer()])],
  server: server ? { proxy: { '/rooms': { target: server, changeOrigin: true }, '/bookings': { target: server, changeOrigin: true } } } : {},
  test: { include: ['src/**/*.test.ts'] },
});
