import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';
import brand from './src/brand.json' with { type: 'json' };

export default defineConfig({
  // index.html takes the public name from the same place as the pages.
  plugins: [{ name: 'brand', transformIndexHtml: (html) => html.replaceAll('{{brand}}', brand.name) }],
  // ONNX Runtime's own files are served from public/ocr/, so the bundle must not carry a second copy.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rolldownOptions: {
      input: {
        main: 'index.html',
        // The version presented to the Firebase hackathon, kept working as it was.
        classic: 'classic.html',
      },
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
});
