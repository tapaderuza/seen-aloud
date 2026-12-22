# Accessibility

Target: WCAG 2.2 AA. **No conformance is claimed**: automated checks find only part of the barriers, and no blind or low-vision person has tried the app yet.

## Checked by script (`npm run build && npm run test:e2e`)

Chromium 159, axe-core 4.14.1. Raw results: `e2e/results/axe.json`.

| Check | Result |
| --- | --- |
| axe (WCAG 2.0, 2.1, 2.2 A and AA, best practices) on 13 states: home, demo question and whole demo in Spanish/light and English/dark, demo with a caught mistake, teacher empty / with an error / with results, student with a lecture, student settings, and the start screen of the hackathon version | 0 violations. `video-caption` is left "needs review" by axe in every state with a video: see below |
| Keyboard: start a lecture, move between scenes, switch descriptions off and on, play | Passes |
| Single-key shortcuts only act inside the player (2.1.4) and can be switched off | Passes |
| Focus: new page to its heading, an error to the field that is missing, results to their heading, language button keeps it | Passes |
| Reflow at 640 and 320 px (200 % and 400 % zoom of a 1280 px window) (1.4.10) | No sideways scrolling on the four pages |
| Text spacing (1.4.12) on the demo | No sideways scrolling |
| Targets of at least 24 px (2.5.8) | Passes on the demo |
| Text mode hands each line to the screen reader (`aria-live="assertive"`) instead of speaking over it | Attribute checked; not heard with a real screen reader |

## Known gaps

- **Captions in the player (1.2.2).** The app plays the video the person opens. It uses their caption file to compare, but does not show it over the picture.
- **Timing of the text mode.** With a screen reader the app cannot know when the reader has finished; the pause is estimated from the length of the line.
- The included voice covers Spanish and British English only.
- The hackathon page (`classic.html`) was checked on 2026-11-26 with axe-core 4.10.2 (0 violations on the start screen, with a track, with the dialog, dark, 375 px). Only its start screen has been checked again.

## Manual protocol (pending, needs a person)

Run each row with **NVDA + Firefox and Chrome**, **JAWS + Chrome** (Windows) and **VoiceOver + Safari** (macOS). Record version, date, tester, result and the exact words heard. Do not mark a row as passed without hearing it.

| # | Task | Expected |
| --- | --- | --- |
| 1 | Open the home page, list headings and landmarks | One `h1`; header, main and footer; levels without jumps |
| 2 | Change the language | The button says the language it changes to; the new page is read with the right pronunciation |
| 3 | Demo: answer the question, then play with descriptions | The answer's feedback is announced once; the description is heard whole and the video waits |
| 4 | Demo: change 91 to 95 | The warning is announced without moving focus |
| 5 | Student: open the sample lecture, choose "text for my screen reader" | Each line is read by the screen reader; the teacher does not talk over it |
| 6 | Student: K, D, R, E, J, L in the player with the reader in focus or forms mode | They act; outside the player they do nothing |
| 7 | Student: change speed, pause, volume and level | Name, role and value are announced |
| 8 | Teacher: press Analyse without a video | The error is announced and focus is on the file field |
| 9 | Teacher: analyse the sample, follow the progress | Progress is announced without flooding; at the end focus is on "Revisa las descripciones" |
| 10 | Teacher: edit a line so a number is wrong, then approve | The issue is announced and linked to the text box |
| 11 | Teacher: Cloud mode, consent dialog | Focus enters the dialog; Escape means no; focus returns |
| 12 | Windows high contrast; browser zoom 400 %; magnifier at 4x | Nothing is lost; focus is always visible |

A session with blind and low-vision students is prepared in [docs/spinuoc/08_VALIDATION_PROTOCOL.md](spinuoc/08_VALIDATION_PROTOCOL.md).

A description track does not, by itself, make a video or a course conform to WCAG, EN 301 549 or any law.
