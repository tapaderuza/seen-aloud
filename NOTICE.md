# Third-party software and data

| Component | Use | Licence |
| --- | --- | --- |
| Firebase JS SDK 13.5 | Hybrid and Cloud modes, hackathon version | Apache-2.0 |
| PP-OCRv6 small, detection and recognition networks (PaddlePaddle, June 2026) | Reading text in pictures. `scripts/copy-ocr.mjs` downloads them from the authors' Hugging Face page, checks their SHA-256 and serves them from this site | Apache-2.0 |
| Pix2Text-MFR (breezedeus), 8-bit ONNX re-export by allahurodrigues, 41 MB | Reading the tall formulas of a slide. Downloaded from this site only when there is one; checked with SHA-256 | MIT, per the card of the original model |
| ONNX Runtime Web 1.31.1 (Microsoft) | Running those networks in the browser | MIT |
| PDF.js 6.5 (`pdfjs-dist`) | Reading the slides of the teacher, only when a PDF is given | Apache-2.0 |
| Tesseract.js 7, tesseract.js-core 7 and its `eng` and `spa` data | Reading text in pictures | Apache-2.0; the npm packages of the data are marked MIT |
| Mediabunny 1.66 | Decoding and writing video files | MPL-2.0 |
| SVOX Pico, compiled to WebAssembly | Included voice. Notice: `public/voice/NOTICE-svox-pico.txt` | Apache-2.0 |
| Atkinson Hyperlegible (Braille Institute), through Fontsource | Typeface | OFL-1.1 |
| axe-core, Playwright, Vitest, Vite, TypeScript, happy-dom | Development only | MPL-2.0 (axe-core); see each package |

The lecture clips in `benchmark/edu/` and `public/demo/` are synthetic: figures, slides and voices were generated for this project.

## Optional program (`local-service/`)

Not part of the app and not redistributed: the person's computer downloads these from huggingface.co when the program is started.

| Component | Licence |
| --- | --- |
| Whisper small (OpenAI), ONNX version by onnx-community | Apache-2.0, per the card of the original model |
| Qwen3.5-0.8B (Alibaba), ONNX version by onnx-community | Apache-2.0 |
| Transformers.js 4.3.2 (`@huggingface/transformers`) | Apache-2.0 |
