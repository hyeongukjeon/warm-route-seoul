# The film

Everything in the film is made here, on one computer: pages that draw one frame at a time, a private headless Chrome that
photographs them, a local voice, and ffmpeg. None of it is part of the app's build.

| File | What it does |
| --- | --- |
| `narration.json`, `narrate.py` | The words, read aloud with Kokoro-82M. Writes the sound and `cues.json`, the time of every sentence |
| `opening.html` | The first ten seconds |
| `film.html?<scene>` | Every other scene, one module each in `scenes/` |
| `app.ts` | Runs the real app in a frame, presses its controls and moves the camera |
| `walk.ts`, `night.ts` | The walker on the app's map, the city at night. Both use the app's own code in `src/core` |
| `capture.mjs` | Photographs the frames of one page |
| `subtitles.mjs` | Writes the subtitles as a file |

What is real and what is drawn: scenes 03 to 07 and 09 are the app itself. The walker, the pointer, the dimming, the time axis,
the dots of scene 08 and the panels of scene 10 are drawn for the film, from the app's answers and from the files in `docs/`.

```bash
python film/narrate.py <model folder> <out>/voice && cp <out>/voice/cues.json film/cues.json
npx vite build --config film/vite.config.ts --outDir <out>/site
npx vite preview --outDir <out>/site --port 5411
node film/capture.mjs <out>/04-two-ways 9701 "film.html?04-two-ways" 0 99999
node film/subtitles.mjs <out>/film.srt
```
