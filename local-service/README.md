# Optional help on this computer

The app works without this program. With it, the app can also:

- **write down what is said** in a lecture that has no captions (Whisper small, Apache-2.0: 252 MB to download, 1.5 GB of memory, about a third of the length of the lecture on 4 cores);
- give a **second reading** of a chart, table or formula (Qwen3.5-0.8B, Apache-2.0: 716 MB, 4.5 GB of memory, 17–49 s a picture).

```
npm install
npm start -- --only speech      # or --only pictures, or nothing for both
```

The first start downloads the models from huggingface.co. After that nothing goes out. The program prints an address and a key: type them in the app, page **Describe a lecture**.

If the app is not at `http://localhost:5173`, add its address: `--origin http://localhost:4173`.

It listens only on `127.0.0.1`, asks for the key, answers only to the app's address, and neither keeps nor logs sound, pictures or answers. What it writes is a draft: it can mishear figures and names, and a person approves every line.
