import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'GUARDIAN_');
  // The server has no CORS setup, so the browser must see the console and the API on one origin.
  const target = env.GUARDIAN_SERVER_URL ?? 'http://localhost:8080';
  const proxy = Object.fromEntries(
    ['/api', '/mcp', '/.well-known/oauth-'].map((path) => [path, { target }]),
  );
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 3000, strictPort: true, proxy },
    preview: { port: 3000, strictPort: true, proxy },
    // The end-to-end tests also look at the gallery, which nobody else gets.
    ...(mode === 'e2e' && {
      build: { rolldownOptions: { input: ['index.html', 'gallery.html'] } },
    }),
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      restoreMocks: true,
      // Vitest empties style sheets. A test compares the gallery with the real one.
      css: { include: /styles\.css\?raw$/ },
      coverage: {
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/**/*.test.{ts,tsx}',
          'src/test/**',
          'src/gallery/**',
          'src/api/schema.gen.ts',
        ],
        reporter: ['html', 'json-summary'],
      },
    },
  };
});
