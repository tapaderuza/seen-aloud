# Seen Aloud

**Audio description for recorded classes: it finds what the teacher shows and does not say, and tells it with evidence, on your own computer.**

*Not affiliated with seenaloud.com, an unrelated commercial audio description service.*

"As you can see, the difference between the two results is obvious." For a blind student that sentence holds no information. Seen Aloud reads the slide, notices that nobody said the figures, and proposes: "Bar chart. Model accuracy: it rises from 62 % (Before) to 91 % (After), 29 percentage points more." It says it where the teacher pauses, or holds the picture when there is no pause.

> This branch (`feature/spinuoc-2027`) is being prepared for SpinUOC 2027 and **is not deployed**. https://seen-aloud.web.app still runs the version presented to #BuildHybridAI 2026, tagged `hackathon-firebase-2026`; its page is also built here as `classic.html`.

## Try it

```bash
npm ci
npm run dev        # http://localhost:5173, no keys and no account needed
```

- **90 seconds** (`#/voz`): one chart and three ways of telling it. The voice agrees, swaps two figures or leaves one out; see what the app does with each.
- **Demo** (`#/demo`): the class above. First only the sound, then with description; see where each figure comes from; put a false figure in it and watch it being held.
- **Teachers** (`#/profesor`): open a video and its captions, review the lines, download the described video, a course package, the track or the script.
- **Students** (`#/estudiante`): open a class, choose the level of detail, repeat, move by scenes, or let your screen reader say the lines.

## How it works

1. Finds the changes of screen, on frames decoded exactly from the file.
2. Reads each screen on the computer: text (PP-OCRv6 small through ONNX Runtime, or Tesseract when it cannot run), and shapes measured in the pixels (bars, sectors, boxes).
3. Turns that into **facts with evidence**: charts, tables, slides, diagrams, code, forms. Bar heights are compared with the figures read on them.
4. Compares the facts with the captions and keeps what was shown and not said.
5. Composes the line from rules, checks every number against the picture and the arithmetic, and flags whatever it could not read well. **Nothing is published until a person approves it.** It shows reasons, never an invented confidence percentage.

No generative model is needed. Gemini Nano, or Gemini in the cloud with your permission, can add what is not text or data; those lines always wait for review.

## What has been measured

On 132 slides drawn by us, 96 of the 99 lines without a warning are right and complete, none is false, and 1,269 of 1,270 altered sentences are caught. These slides are no longer blind: faults seen in them were fixed. Printed formulas are now read (9 of 10 there); line charts and charts without written figures mostly wait for a person. [Full report, with the failures (Spanish)](docs/spinuoc/V3_BENCHMARK.md).

**False sentences without figures** ("it is safe" when the slide says "it is not safe") used to go through: 4 of 54 were noticed. Now 54 of 54 are, in a set fixed before the change but written by the same author. The price is more warnings when a person rewords a true line. [Report (Spanish)](docs/spinuoc/V5_AUDIT.md).

**On real lessons it is far weaker.** On 14 UOC videos kept aside for the purpose and run once, 9 of 35 lines without a warning could be published as they were. One said something false; the others were incomplete, out of order or not worth saying. It solved 9 of 63 moments with no help. An AI assistant judged them, not an independent person. This is why no line is published on its own. On 15 other videos with clean slides, which are easier, it was 18 of 24, and 21 of 26 when the teacher also gave the PDF of the slides (optional, experimental; the difference may be chance): [report (Spanish)](docs/spinuoc/V4_SLIDES_AND_OMISSIONS.md). [Protocol](benchmark/real/exam/PROTOCOL.md) and [result](benchmark/real/exam/RESULTS.md) of the first; [earlier samples (Spanish)](docs/spinuoc/REAL_WORLD_BENCHMARK_V2.md).

**Not measured yet:** real lectures in Spanish against a human reference, a professional describer as reference, review time, and whether blind or low-vision students understand more. No one with a visual impairment has tried it.

## Tests

```bash
npm test             # 671 unit and integration tests
npm run typecheck
npm run build && npm run test:e2e   # 20 browser tests, axe on 29 states; needs ffmpeg, python3 and `npx playwright install chromium`
```

[Privacy](docs/PRIVACY.md) · [Accessibility and manual protocol](docs/ACCESSIBILITY.md) · [Exports and their limits](docs/EXPORT.md) · [Security](docs/SECURITY.md) · [Third-party notices](NOTICE.md) · [SpinUOC 2027 application (Spanish)](docs/spinuoc/PROGRESS.md)

## Layout

```
src/edu/       reading, facts, comparison with the speech, wording, checks (lecture mode)
src/voice/     included voice (SVOX Pico, WebAssembly)
src/export/    timeline, video, audio, course package, project
src/player/    lecture player; the hackathon player
src/ui/        demo, teacher and student views
src/ai, src/media, src/track, src/firebase, src/config    hackathon version, reused where noted
benchmark/edu/ clips, runner, scorer, raw results
benchmark/real/ real lectures: protocols, runners, counts, and the exam on reserved videos
e2e/           browser tests
```

---

# The hackathon version (`classic.html`)

What follows describes the version presented to #BuildHybridAI 2026.

**Audio description tracks for your videos, written by Gemini Nano on your own computer, with the cloud as a backup.**

*Not affiliated with seenaloud.com, an unrelated commercial audio description service.*

Roughly 2.2 billion people live with a vision impairment, and almost no everyday video (course lectures, family clips, product demos, local news) has an audio description track. Human description costs real money per minute, and cloud tools ask you to upload the whole video. Seen Aloud takes a different route: the frames are described by **Gemini Nano inside Chrome**, so the pictures stay on your computer, and only *text* is sent to Gemini in the cloud when it helps to write the final track.

**Who needs it.** People who publish video but cannot pay for human description or upload private footage: a lecturer recording a course, a city council posting a public meeting, a small team shipping a product demo. For many of them it is a legal duty, not a nice-to-have: audio description for prerecorded video is WCAG success criterion 1.2.5 (Level AA), which EU public-sector sites must meet through EN 301 549, and which US state and local governments must meet under the 2024 ADA Title II rule (WCAG 2.1 AA). After an extension published on April 20, 2026, the US compliance dates are April 26, 2027 for governments serving 50,000 people or more and April 26, 2028 for smaller ones ([ada.gov fact sheet](https://www.ada.gov/resources/2024-03-08-web-rule/)). Seen Aloud gives them a first draft track in minutes that a person reviews and edits, instead of no track at all. It does not make a video compliant by itself.

Built for the #BuildHybridAI 2026 hackathon on **Firebase AI Logic hybrid inference** (platform: Web / Chrome).

**Live demo:** https://seen-aloud.web.app (desktop Google Chrome 148+; Gemini Nano is optional, the app asks before using the cloud for frames). Real Private and Hybrid runs on Gemini Nano, with the network checked outside the page: [docs/GEMINI_NANO_VALIDATION.md](docs/GEMINI_NANO_VALIDATION.md).

**For judges:** [5-minute quickstart](docs/JUDGE_QUICKSTART.md) · [Benchmark](docs/BENCHMARK.md) · [Privacy](docs/PRIVACY.md) · [Security](docs/SECURITY.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Final audit](docs/FINAL_AUDIT.md)

![The ledger after describing a video: 4 requests on the device, 1 in the cloud, 0 frames left the computer](docs/screenshot.jpg)

*After describing a 45-second explainer: Gemini Nano described every frame on the computer, Gemini in the cloud wrote the final script from text only, and no frame left the machine.*

## What it does

1. **Finds scenes** locally (no AI): samples the video, compares frames, cuts at changes, splits long static shots. A change also counts when it stands out from the video's own motion, so the slide changes of a recorded lecture or screencast are found too.
2. **Finds pauses**: from your captions (WebVTT/SRT) if you have them, otherwise by listening for quiet stretches in the soundtrack. A description is only placed where nobody is talking.
3. **Describes each scene** by sending one key frame to Gemini Nano through Firebase AI Logic (`PREFER_ON_DEVICE`). The prompt carries the previous scene so the narration stays coherent.
4. **Writes the track**: one text-only request (`PREFER_IN_CLOUD`) sees every scene's notes, the on-screen text, the dialogue and each pause's word budget, and writes a consistent narration. Lines that still do not fit are shortened on the device.
5. **Plays it**: the built-in player speaks each description with the browser's voice, ducks the soundtrack, and **pauses the video** for descriptions longer than their pause (extended audio description, WCAG 2.2 SC 1.2.7).
6. **Exports** a `WebVTT` description track (`<track kind="descriptions">`) and a plain script, and lets you edit every line.

## How it uses Firebase AI Logic hybrid inference

Each task gets its own `getGenerativeModel` instance with its own `InferenceMode` ([src/ai/firebaseProvider.ts](src/ai/firebaseProvider.ts), policy in [src/ai/engine.ts](src/ai/engine.ts)):

| Task | Mode | Why |
| --- | --- | --- |
| Describe a frame (image + text) | `PREFER_ON_DEVICE` | Many small calls; the frames are the private part of the video, and on-device is free. |
| Write the whole track (text only) | `PREFER_IN_CLOUD` | Needs every scene at once, more than Nano comfortably holds. Only text leaves the device. |
| Fit a line to its pause | `PREFER_ON_DEVICE` | Tiny rewrite, no reason to pay or wait for the network. |
| **Private** mode | `ONLY_ON_DEVICE` | Nothing is ever sent to the cloud. |
| **Cloud** mode | `ONLY_IN_CLOUD` | For machines without Gemini Nano. |

Details that matter in practice:

- **One JSON Schema, two paths.** The same schema is passed as `onDeviceParams.promptOptions.responseConstraint` and `inCloudParams.generationConfig.responseJsonSchema`, so on-device and cloud answers have the same shape.
- **The privacy promise is enforced, not assumed.** The SDK falls back to the cloud when Chrome has no `LanguageModel` at all, even in `ONLY_ON_DEVICE`. The engine checks availability first and refuses to run in Private mode without Nano (`PrivacyGuardError`). In Hybrid mode, if frames would have to go to the cloud, the person is asked once per video.
- **Mid-request failures are handled.** The SDK only falls back when Nano is unavailable *before* the call; if Nano accepts a request and then fails, the engine retries it in the cloud with the same consent rules.
- **A visible ledger** shows requests on device vs. in the cloud, and the number of frames that left the computer, using `response.inferenceSource`.
- **Download on a user gesture.** `initializeDeviceModel()` runs from a button click with a progress callback.

Other Firebase products:

- **App Check** (required): reCAPTCHA Enterprise in production, the debug provider on localhost ([src/firebase/client.ts](src/firebase/client.ts)).
- **Remote Config**: cloud model name, scene sensitivity, words-per-second, house-style notes, all validated and clamped ([src/config/settings.ts](src/config/settings.ts)), so the cloud model can be swapped without a redeploy.
- **Authentication** (anonymous) + **Firestore**: saved tracks (text and timings only, never video or frames), protected by [firestore.rules](firestore.rules).

## Run it

Requirements: Node 20+, Google Chrome 148+ on desktop. Gemini Nano is optional (the cloud path works without it).

```bash
npm install
cp .env.example .env.local   # fill in your Firebase web app config
npm run dev                  # http://localhost:5173
```

### Firebase setup (about 10 minutes)

1. Create a Firebase project and a **Web app**; paste its config into `.env.local`.
2. **AI Logic** → Get started → choose the **Gemini Developer API** (free tier is enough).
3. **App Check** → register the web app with reCAPTCHA Enterprise (put the site key in `.env.local`) and enforce it for Firebase AI Logic. For local development, run the app once, copy the debug token printed in the browser console, and add it under *Manage debug tokens*. Never commit it.
4. **Authentication** → enable the *Anonymous* provider.
5. **Firestore** → create a database and deploy [firestore.rules](firestore.rules).
6. (Optional) **Remote Config** → add `cloud_model`, `scene_threshold`, `words_per_second`, `style_notes`.

### Enable Gemini Nano in Chrome

The Prompt API is on by default in desktop Google Chrome 148 and later ([Chrome docs](https://developer.chrome.com/docs/ai/prompt-api)). On Chrome 158 a fresh profile with no flags reported text and image input as `downloadable`, in English and Spanish. Press **Download Gemini Nano** in the app header (about 4 GB here, once). Chrome's requirements ([get started](https://developer.chrome.com/docs/ai/get-started)): Windows 10/11, macOS 13+, Linux or a Chromebook Plus; **at least 22 GB free on the drive that holds the Chrome profile**; a GPU with more than 4 GB of memory, or 16 GB of RAM and 4 CPU cores; an unmetered connection for the download. If the download never starts, open `chrome://on-device-internals` (turn on debugging pages in `chrome://chrome-urls` first): under **Broker State** Chrome says which criterion failed. **For Gemini Nano 4**, the model the contest names for Web, turn on **Gemma 4 for Built-in AI** in `chrome://flags` and restart Chrome before pressing Download. Chrome then downloads the Gemma 4 model (2.4 GB here). Seen Aloud was validated with it on the live site ([GEMINI_NANO_VALIDATION.md](docs/GEMINI_NANO_VALIDATION.md), section 8). Without Gemini Nano, Hybrid mode asks before using the cloud.

### Try it

`npm run sample` (needs ffmpeg) creates `samples/demo.mp4`, a short video with three distinct scenes and pauses. Any MP4/WebM works.

## Tests

```bash
npm test         # includes: hybrid routing, privacy guard, consent, Gemini Nano timeouts and download watch, ledger, player, pause states, cancellation, local review, scene and pause detection, WebVTT
npm run typecheck
```

The hybrid policy tests run the real engine against a fake provider that behaves like the SDK's routing, covering the privacy guard, consent, fallback and ledger.

## Accessibility

The people this is for use screen readers, so the app itself has to work with one.

- **Checked:** axe-core 4.10 reports no violations on the start screen; the whole flow runs from the keyboard (skip link, mode radios, language, file pickers, Describe, player, every line); progress, errors and the device status are live regions; each scene's line, its word counter ("too long for the pause" is announced) and its Fit / Describe again buttons name the scene they belong to; saved tracks name the track in Load / Delete.
- **Not yet:** a session with blind or low-vision users, and a full screen-reader run with NVDA or VoiceOver. Those come before any claim that it is easy to use.

## Layout

```
src/ai/        Firebase AI Logic provider, hybrid policy, prompts, schemas, parsers
src/media/     scene cuts, soundtrack pauses, caption gaps, frame capture (all local)
src/track/     word budgets, WebVTT/SRT, script export
src/player/    voiced playback with extended-description pauses
src/firebase/  App Check, Auth, Firestore, Remote Config
src/config/    settings and their Remote Config bounds
tests/         vitest
```

## What was built during the contest period

Everything in this repository was written for #BuildHybridAI 2026 starting 11 Nov 2026. It was developed with Claude Code as the coding assistant. No pre-existing application code is included. Third-party code in that version: the Firebase JS SDK (Apache 2.0). For the current list see [NOTICE.md](NOTICE.md).

## License

Apache 2.0, see [LICENSE](LICENSE).
