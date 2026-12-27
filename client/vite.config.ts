import react from '@vitejs/plugin-react';
import { defineConfig, lazyPlugins } from 'vite-plus';

const server = 'http://localhost:3000';

export default defineConfig({
  plugins: lazyPlugins(() => [react()]),
  define: {
    'import.meta.env.VITE_BUILD_TIME': JSON.stringify(new Date().toISOString()),
  },
  server: {
    proxy: {
      '/api': server,
      '/socket.io': { target: server, ws: true },
    },
  },
});
