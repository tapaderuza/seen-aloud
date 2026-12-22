import { defineConfig } from 'vite';

/** Builds only the benchmark page, into its own folder, so the app never ships it. */
export default defineConfig({
  build: { target: 'es2022', outDir: 'dist-bench', rolldownOptions: { input: { benchmark: 'benchmark.html' } } },
});
