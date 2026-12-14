import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { proxy: { '/api': process.env.GLF_API_ORIGIN ?? 'http://127.0.0.1:4100' } },
  preview: { proxy: { '/api': process.env.GLF_API_ORIGIN ?? 'http://127.0.0.1:4100' } },
  build: {
    rolldownOptions: {
      input: {
        prototype: fileURLToPath(new URL('./index.html', import.meta.url)),
        designPreview: fileURLToPath(new URL('./design-preview.html', import.meta.url)),
      },
    },
  },
});
