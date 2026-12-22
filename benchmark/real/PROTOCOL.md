# Real lectures: protocol

Written on 2026-12-22, before any result was seen. Code under test: the commit in `summary.json`, with no change to `src/` for this run.

- **Material:** AD4Edu (Psychias and Gao, arXiv 2610.17042): stills of recorded university lectures in English, with the lecturer's words around each moment. The stills come from copyrighted videos and are for research use only: **none of them, nor their text, is kept in this repository**. Only counts and moment identifiers are.
- **Sample:** 48 moments of the test split, seed 2027, one per still, taken in turns from each lecture. No moment is replaced for being hard.
- **Input:** each still becomes a 12-second video; the transcript window of the dataset becomes its captions.
- **What is counted:** lines published without a person, lines held for a person, moments with nothing to say; and, for each published line, whether what it says is on the picture.
- **Who checks:** the assistant that wrote the code, by looking at each still. This is **not** an independent check. A line is wrong if any word or figure a listener would rely on differs from the picture; a line can be right and useless, and that is counted apart.
- **What it does not tell:** whether anyone understands more, how the app handles motion, or Spanish lectures.
- The first run is the one reported, whatever it says.

## Second sample

Added on 2026-12-22 after the first run, whose results led to changes in the code. The first sample is from then on a development sample.

- **Sample:** 60 moments of the training split, seed 2028, from lectures that are not in the first sample.
- The code is committed before the sample is drawn, and it is run once. Everything else is as above.

## Third sample

Added on 2026-12-22 after the second run, whose results led to more changes: the second sample is a development sample too.

- **Sample:** 60 moments of the training split, seed 2029, with stills that are in no earlier sample. The dataset has no lectures left that were not used, so they come from the lectures of the second sample. It is a weaker test than the second one.
- Committed before drawing, and run once.

## Fourth sample

Added on 2026-12-22 for the V2 code, before drawing it.

- **Code:** frozen at `65cbf91`. Nothing in `src/` changes between that commit and this run.
- **Sample:** 60 moments of the training split, seed 2030, with stills that are in no earlier sample. As with the third, the lectures were already used.
- **Same moments, two versions:** the third sample is also run again with the frozen code, to compare with what the previous version did on it. The V2 work was not tuned on any of the four samples, but its author had seen the first three.
- Run once; the first run is the one reported.

## Fifth sample

Added on 2026-12-22 after the fourth run, whose results led to changes (cards read as a table, a formula taken for code, scraps of pictures holding a whole page, fractions in one sign). The fourth sample is a development sample from then on.

- **Code:** the commit that adds this paragraph.
- **Sample:** 60 moments of the training split, seed 2031, with stills that are in no earlier sample. Run once.

## Sixth sample

Added on 2026-12-22 after the fifth run, whose results led to two more rules (one formula among sentences is held; so is a table that could not be put together). The fifth sample is a development sample from then on.

- **Code:** the commit that adds this paragraph. `src/edu` does not change after it.
- **Sample:** 60 moments of the training split, seed 2032, with stills that are in no earlier sample. Run once, and reported whatever it says.
- A second reading of 21 recorded lessons from the UOC repository that were set apart and never opened: the first six by identifier are run.

## Correction (22/12/2026, after the runs)

The fourth, fifth and sixth samples were drawn from the file with the 17 lectures of the **first** sample (dentistry, machine learning, mathematics), not from the training split as written above. The moments are new, the lectures are not. The fair comparison for them is the first sample, not the third.
