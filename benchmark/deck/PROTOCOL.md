# Exam with recordings and their slides: protocol

Written on 23/12/2026, before any of the fifteen exam lessons was opened.

## Questions

1. With the same readings, are the lines better with the PDF of the slides than without it?
2. Does the app know which of the things on the slide the teacher has not said?

## Material

- UOC open repository, Creative Commons, Spanish or Catalan, items with **both** a video (3 to 140 MB) and a PDF of the presentation (under 30 MB) that no earlier set of this project had used: 69. Shuffled with seed 2040; the first 7 are for development, the next 15 for the exam.
- Exam: `43d22abe 9a91d3ed 1d848ae8 b8cc7ca0 f5bdafcc 44ad78b7 90bda6d0 cebcc76d eba83272 c0901113 014d26af 63b3bf08 f9357b25 c68adac0 6a1f40c9`.
- Of each video, the first seven minutes. Videos, PDFs, pictures, words and transcripts stay out of this repository.

## Running

- The code is frozen in a commit before the run. If it breaks, the crash is a result.
- Every lesson is read once. From those same readings the lines are written twice: without the PDF and with it. What changes is due to the PDF.
- Of these lessons only two pictures are looked at beforehand, to note whether the video shows the slides of its PDF. Those that do not are still run: there the PDF must change nothing.

## Judging question 1

- Up to four moments of each lesson with a slide on screen, at random (seed 2041), and always up to two more in which the two versions differ.
- For each one the judge sees the picture first and the two texts afterwards, as A and B, without being told which is which. The order is drawn by the seed.
- Verdicts as in `benchmark/real/exam/PROTOCOL.md`: right, minor, partial, disorder, severe, noise.
- Reported: usable as they are (right or minor) among the lines without a warning, for each version; false ones; how many lines wait for a person; lines that got better and lines that got worse.

## Judging question 2

- Transcripts by whisper-small on this computer, with its mistakes: it is what a teacher without captions would have.
- From the slides in the sample, up to four facts each. The judge reads what is said during that moment and marks whether a listener already knows the fact (`said`), or not (`unsaid`), **before** seeing what the app decided.
- Reported: unsaid facts the app takes for said (**a hole for the listener**), and said facts it takes for unsaid (a repetition).

## Limits, decided beforehand

The judge is the AI assistant that wrote the code, not an outsider. These are presentations of final projects, not lectures. No person who is blind takes part, so nothing here says whether the lines help.

## Notes written afterwards

- Code frozen at `1a9339e`. The key was fixed at `00e4424` (`key.sha256`), before any line was read, and the verdicts committed at `8480bc1`, before any fix.
- Two pictures per lesson, and one page of its PDF, were looked at while the run was under way.
- Lesson `43d22abe` lasts 12 seconds. In `f5bdafcc` the PDF is made of pictures: with it and without it are counted as the same.
- Question 2 was done on the eleven lessons that show slides. The first seven, in Spanish, were labelled after the fixes to the lines had begun; the decisions judged are those of the frozen code.
- `m67` has no verdict: a wait for a person, counted as such.
