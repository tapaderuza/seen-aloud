import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vite';

/** Builds only the benchmark page, into its own folder, so the app never ships it. */
export default defineConfig({
  // ONNX Runtime's own files are served from public/ocr/, so the bundle must not carry a second copy.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  build: { target: 'es2022', outDir: 'dist-bench', rolldownOptions: { input: { benchmark: 'benchmark.html' } } },
});
