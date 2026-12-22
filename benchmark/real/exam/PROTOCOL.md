# Exam with fifteen reserved lessons: protocol

Written on 22/12/2026, before any of the fifteen videos was opened. They were set apart by identifier on the same day and nobody, person or program, has looked at a frame of them; only their length was read, to plan the run.

## What is frozen

- **Code:** commit `1bcd3f8`. (This file came in `16ed2db`; one rule was changed after it, still before any video was opened: a closing card with only social accounts is not read.) Nothing in `src/` changes between it and the run. If the run breaks, the crash is reported as a result; only the tool that runs it may be mended.
- **Videos:** `3106fce8 3f69688c 57ce5bee 657a2555 65cb6863 732ebc23 7bf99ba4 7c35fc2e 7eb71fe1 83fd2476 9ea5328a a1dfe23e c377fca4 cc56b257 cf8bf9ac`: final-degree presentations and teaching videos in Spanish or Catalan from the UOC open repository. They stay out of this repository, and so do their pictures and their text: here there are only identifiers, times, counts and verdicts.
- **Input:** the video alone. No captions, as most of these come without them. So everything on the screen counts as unsaid, and what this measures is reading and wording, **not** whether the app knows what the voice has said.

## Exclusions

Decided now: a moment is left out of the judged sample only if (1) the picture is a person or a room and nothing else, or (2) the picture shows personal data of a third party. Each one is listed with its reason. A picture that is hard, dense, in Catalan or English, or badly compressed is **not** a reason.

## Automatic measures (every moment of every video)

Lines released without a warning, held, and silent; warnings by kind; seconds of extra audio per minute; analysis time over length; memory; crashes.

## Judged sample

- Seed 2033. From each video, at random: up to three moments with a released line, up to two held, up to one silent.
- **The key comes first.** The judge sees only the picture and writes what a listener needs from it (title, the points, figures with their labels, relations). The key is committed before the app's lines are read.
- Then each line gets one verdict:

| Verdict | Meaning |
| --- | --- |
| `right` | Everything it says is on the picture, and it says what the key asks for |
| `minor` | True, with a slip that changes no meaning: a letter, an accent, a comma |
| `partial` | True, but it leaves out something the key asks for and does not say so |
| `disorder` | True pieces in an order or grouping that is hard to follow |
| `severe` | A listener would learn something false: a wrong figure or sign, a figure given to another label, a relation turned round, a changed word that changes the sense, a formula that is not the one shown |
| `noise` | Reads what is not content: a menu, a logo, a clock, scraps |

- **Useful** means `right` or `minor`, and the picture had something to teach.
- For a held line: is it `right` as it stands (the warning was needless), or did it need the person? For a silent moment: was there something to say?

## What is reported

1. Precision of released lines: not `severe` and not `noise`, over all released; and, stricter, `right` or `minor` over all released. With the 95 % Wilson interval, and by video, because moments of one video are not independent.
2. Useful proposals with no correction, over all moments with content.
3. Needless warnings: held lines that were right as they stood.
4. Omissions: silent moments with content.

The goals set beforehand (over 90 % precision without warnings, over 50 % useful with no correction) are goals. The report says whether each was met.

## Who judges, and what needs a person

The judge is the assistant that wrote the code, looking at each picture. **It is not independent**, and it may read a picture wrongly in the same places as the program. Only a person can say whether a line is *useful* to someone who cannot see, whether the order can be followed by ear, and whether the voice's own words made it unnecessary. For that:

- `annotate.html` shows a person the same sample, picture first and line afterwards, without telling which lines the app had doubts about. It runs in the browser, sends nothing and saves a CSV.
- `agree.mjs` compares two such files: agreement and Cohen's kappa for the verdicts and for "useful".

Until a second person has done it, the figures are to be quoted as "judged by the authors' assistant".

## After the run

The first run is the one reported. What is learnt from these videos may be used to improve the program; from then on they are development material, and any later figure on them is not blind.

## Notes made during the run, before reading the lines

- **Order of the draw.** `732ebc23`, 19 minutes long, was still being analysed after 80 minutes when the other fourteen had finished. The sample was drawn from the fourteen; if it ends, its own moments are drawn apart with the same seed.
- **The key** was written from the pictures alone. It quotes the slides of third parties, so it is not published: `key.json` holds its SHA-256, the excluded moment (somebody's e-mail and telephone) and the moments with nothing to teach.
- **A leak.** While the warnings were being counted, a badly written script printed the pieces of text that had caused them. The judge saw those before writing the key: loose words of *held* lines, with no moment they belonged to. No released line was seen. The verdicts on held lines are therefore less blind than the others.
