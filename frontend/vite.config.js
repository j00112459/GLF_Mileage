import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: {
        prototype: fileURLToPath(new URL('./index.html', import.meta.url)),
        designPreview: fileURLToPath(new URL('./design-preview.html', import.meta.url)),
      },
    },
  },
});
