# Third-party software and data

| Component | Use | Licence |
| --- | --- | --- |
| Firebase JS SDK 13.4 | Hybrid and Cloud modes, hackathon version | Apache-2.0 |
| PP-OCRv6 small, detection and recognition networks (PaddlePaddle, June 2026) | Reading text in pictures. `scripts/copy-ocr.mjs` downloads them from the authors' Hugging Face page, checks their SHA-256 and serves them from this site | Apache-2.0 |
| ONNX Runtime Web 1.31.1 (Microsoft) | Running those networks in the browser | MIT |
| Tesseract.js 7, tesseract.js-core 7 and its `eng` and `spa` data | Reading text in pictures | Apache-2.0; the npm packages of the data are marked MIT |
| Mediabunny 1.66 | Decoding and writing video files | MPL-2.0 |
| SVOX Pico, compiled to WebAssembly | Included voice. Notice: `public/voice/NOTICE-svox-pico.txt` | Apache-2.0 |
| Atkinson Hyperlegible (Braille Institute), through Fontsource | Typeface | OFL-1.1 |
| axe-core, Playwright, Vitest, Vite, TypeScript, happy-dom | Development only | MPL-2.0 (axe-core); see each package |

The lecture clips in `benchmark/edu/` and `public/demo/` are synthetic: figures, slides and voices were generated for this project.
