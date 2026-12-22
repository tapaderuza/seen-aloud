# What the exports contain, and where they were tried

| Export | Contents | Tried |
| --- | --- | --- |
| Description track (`.vtt`) | Lines a person approved, or wrote with no warning left, with their times in the original video | Opened again by the app; not tried in other players |
| Script (`.txt`) | The same lines, to read or send | Yes |
| Voice only (`.wav`) | The spoken lines at their place in time | Duration checked with ffprobe |
| Described video (`.webm` or `.mp4`) | The original picture and sound with the descriptions mixed in. Where a line does not fit in a pause the picture is held, so the video gets longer | Rendered and checked with ffprobe in Chromium 159 on Linux |
| Course package (`.zip`, SCORM 1.2) | One page with the described video, its track and the text, which can also be shown live | Uploaded, played and recorded in a local Moodle 5.1.10 ([steps](spinuoc/MOODLE_VALIDATION.md)). **Not tried in Canvas or Blackboard** |
| Editable project (`.seenaloud.json`) | Lines, evidence, review decisions. No pictures | Saved, reopened by the student view |

## Limits

- **MP4 needs an AAC encoder in the browser.** Where there is none (as in the Chromium used for the tests) the video is WebM with Opus. Which desktop browsers give MP4 has not been checked one by one.
- The app does not record the browser's own voices: the Web Speech API gives no access to their audio. The exported voice is the included one (SVOX Pico, compiled to WebAssembly), which sounds synthetic. It exists here in Spanish and British English.
- Lines waiting for a person are never exported. The app says how many are missing.
- The SCORM package reports "incomplete" and "completed" (when the video ends). It has not been certified.
- Rendering decodes and encodes the whole video on the computer. It has been tried on videos under one minute; for long lectures only the analysis has been tried (51 minutes).
