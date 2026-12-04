# AvatarScript

Turn an avatar and text into a lip-synced, acted video:

```
avatar package + text ──► AvatarScript (.avs) ──► compiler + TTS ──► score.json + audio ──► video.mp4
```

AvatarScript defines a standard avatar package, a script language for directing an avatar's
speech, emotion and gestures, and a compiler and renderer that produce the video. The first
runtime is the mesh avatar engine, [mesh-avatar](https://www.npmjs.com/package/mesh-avatar) from
[mesh-avatar-studio](https://github.com/shinshin86/mesh-avatar-studio).
See [PLAN.md](PLAN.md) for the design and milestones.

## Status

Early, but working end to end: speech from ElevenLabs, OpenAI or Gemini, Japanese and English
lip sync, emotions and motions, rendered to MP4 with the mesh engine; an avatar that sings a song
made with [JingleScript](https://github.com/receptron/jinglescript); a tool for LLMs
(`manageAvatarScript`) and a [GUI Chat Protocol plugin](gui-plugin) that carries it, in which the
avatar performs live in the page and a video is made only on request. Not yet: gaze and emphasis
rendering.

## Install

Requires Node.js 22.18+ and ffmpeg. The package includes the mesh avatar engine, so nothing
else is needed to render.

```sh
npm install avatarscript
npm install onnxruntime-node             # only for --tts openai or gemini (timing by alignment, ~290 MB)
echo "ELEVENLABS_API_KEY=..." > .env    # read from the environment or ./.env
```

## Command line

```sh
npx avatarscript make --avatar https://raw.githubusercontent.com/receptron/mulmocast-media/main/avatars/ani \
  --script example:hello-ja --tts elevenlabs -o out/hello-ja.mp4
```

`--script example:<name>` reads a sample script shipped with the package
([`examples/*.avs`](examples): `hello-ja`, `hello-en`, `subtitles-ja`); `--script` otherwise takes
your own `.avs` or plain `.txt` file.

> **`npx avatarscript` does not work inside a clone of this repository.** npx finds the project
> itself instead of the published package, and a package is never linked into its own
> `node_modules/.bin`, so it fails with `sh: avatarscript: command not found`, even after
> `yarn build`. Run it from any other folder, or in the clone use one of:
>
> - `yarn avatarscript make ...`: the CLI from source
> - `node dist/cli.js make ...`: the built CLI, after `yarn build`
> - `npx avatarscript@latest make ...`: the published package, fetched from npm

This writes `out/hello-ja.wav`, `out/hello-ja.score.json` and `out/hello-ja.mp4`. Synthesized
speech is cached per segment in `out/.tts-cache/`, so changing motions or one sentence does not
request the whole script again. `--tts mock` runs the pipeline offline with a buzzing stand-in
voice. The steps can also be run separately with `compile` and `render`; run
`npx avatarscript --help` for all options (voice, model, size, fps, background, seed).

`--avatar` takes a mesh-avatar-studio project folder (`rig.json` + `built/`) or a folder with an
`avatar.json` manifest, on disk or at an http(s) URL. The repository includes one sample avatar,
[`avatars/ani`](avatars/ani) (not in the npm package); the URL above is the same avatar, published in
[mulmocast-media](https://github.com/receptron/mulmocast-media/tree/main/avatars), so it works
without a clone.

From a URL, the package's small JSON files are fetched each time and its images are cached in
`~/.cache/avatarscript/avatars/` (or `$AVATARSCRIPT_AVATAR_DIR`), per build of the avatar, so an
updated avatar is fetched again. Only files inside the package's folder are fetched, each at most
32 MB, and images must be PNGs. Redirects are followed only within the same origin, so use direct
file URLs (`raw.githubusercontent.com`, not `github.com/.../raw/...`). Put a commit in the URL instead of `main` to pin a version. Only the text is sent to ElevenLabs; avatar images stay local, and the
render page has no network access.

## Library

[`examples/make-video.ts`](examples/make-video.ts) is a complete, runnable example. In short:

```js
import { loadAvatar, parseScript, compile, render, createTts, toWav } from "avatarscript";
import { writeFile } from "node:fs/promises";

const avatar = await loadAvatar("path/to/avatar"); // or an https:// URL of the avatar folder
const tts = createTts({ provider: "elevenlabs", cacheDir: "out/.tts-cache" }); // key from ELEVENLABS_API_KEY
const { score, audio } = await compile(parseScript("[emotion:happy] Hello! <nod>"), tts, { lang: "en", audioName: "hello.wav" });
await writeFile("out/hello.wav", toWav(audio));
await render({ avatar, score, audioPath: "out/hello.wav", out: "out/hello.mp4" });
```

`compile` returns the timed score and the audio; `render` turns a score into a video.
`ScoreSchema` and `AvatarManifestSchema` (zod) validate scores and manifests read from files.

### Speech you already have (`compileTimeline`)

A host that does its own text-to-speech (MulmoCast does) places existing audio files on a
timeline; no TTS is called, and timing comes from forced alignment (needs `onnxruntime-node`):

```js
import { avatarAspect, compileTimeline, loadAvatar, render, toWav } from "avatarscript";

const { score, audio } = await compileTimeline(
  [
    { text: "みなさん、こんにちは！", audio: "beat0.mp3", start: 1.0, emotion: "happy", motions: [{ motion: "nod", at: "こんにちは" }] },
    { text: "スライドの上で説明します。", audio: "beat1.mp3", start: 4.2 },
  ],
  { lang: "ja", duration: 9, view: { background: "transparent" } },
);
await writeFile("voice.wav", toWav(audio)); // moves the head with the voice
const avatar = await loadAvatar("path/to/avatar"); // or an https:// URL of the avatar folder
const height = 446, width = Math.round(height * avatarAspect(avatar.rig) / 2) * 2;
// one continuous, see-through avatar track, picture only, to overlay on another video
await render({ avatar, score, audioPath: "voice.wav", audio: false, out: "avatar.webm", width, height });
```

`motions[].at` names words in the text: the motion starts where they are spoken.
`avatarAspect` gives the avatar's width ÷ height, to size a track that holds nothing else. Pass
`padTop: 0` to both `avatarAspect(rig, 0)` and `render` for a track overlaid on other video: some rigs
crop the flat top edge of their image, which is only hidden when the avatar reaches the top of the
frame. (Placed with `avatar-y`/`avatar-scale` inside the frame, the whole image is shown already.)
Decode the WebM with `-c:v libvpx-vp9` in ffmpeg to keep its alpha.

### A song from JingleScript (`compileSong`)

[JingleScript](https://github.com/receptron/jinglescript) renders a score to audio and writes a
timing map beside it (`jinglescript-timing/1`): when every note, beat and lyric syllable happens.
The lyric syllables are all a mouth needs, so the avatar sings the song with no speech synthesis,
no alignment and no dependency on JingleScript:

```sh
npx avatarscript sing --avatar <dir|url> --audio song.mp3 --timing song.timing.json -o song.mp4 --subtitles
```

```js
import { compileSong, loadAvatar, parseSongTiming, render } from "avatarscript";
import { readFile } from "node:fs/promises";

const timing = parseSongTiming(JSON.parse(await readFile("song.timing.json", "utf8")), "song.timing.json");
const score = await compileSong(timing, { audioName: "song.mp3", emotion: "happy" });
await render({ avatar: await loadAvatar("path/to/avatar"), score, audioPath: "song.mp3", out: "song.mp4", subtitles: true });
```

- The vowel opens on each note and is held for the note's length; its consonant shapes the mouth
  just before the note (70 ms; 100 ms for lips that close: ま, ば, ぱ), as it is sung. A rest of
  0.12 s or more closes the mouth; a shorter gap holds the vowel into the next note.
- Kana lyrics (one mora per note) follow these rules; other text is spread over its note as speech.
- Each lyric line is a caption (`subtitles` draws it), and the avatar moves with the sound during
  the lines only, not through an interlude.
- Only `format`, `duration` and `lyrics` of the timing map are read; a map without lyrics, or of
  another format, is refused with what to do. `track` picks the track when several have lyrics.
- `audioDelay` moves every time by how late the audio plays against the map. The default follows
  the audio's name: JingleScript's MP3 starts 23 ms late (1105 samples at 48 kHz, its encoder's
  delay, which the file does not record), its WAV on time.

### Text-to-speech

There is one API for every provider: `createTts({ provider, model?, voice?, apiKey?, options?, cacheDir? })`.
The provider is a parameter, and whatever it sends natively is normalized, so application code
does not change when the provider or model does:

- `synthesize(request)` always returns `Speech`: mono samples at `SPEECH_SAMPLE_RATE` (24 kHz) and
  one `{ start, end }` per character of the text. Other sample rates are resampled; timing that does
  not match the text is an error.
- `model` and `voice` default to the provider's; `apiKey` defaults to its environment variable.
  Provider-specific settings go in `options` and are checked by that provider.
- Providers today:

  | provider | key | timing | voice emotion | options |
  |---|---|---|---|---|
  | `elevenlabs` | `ELEVENLABS_API_KEY` | ElevenLabs', corrected against the audio | v3 audio tags | `emotionTags`, `seed` |
  | `openai` | `OPENAI_API_KEY` | forced alignment | `instructions` (gpt-4o-mini-tts) | `instructions`, `emotionInstructions`, `speed` |
  | `gemini` | `GEMINI_API_KEY` | forced alignment | director's notes | `instructions`, `emotionInstructions` |
  | `mock` | — | exact, made up | — | — |

- OpenAI and Gemini return audio only. Since the text is known, its timing is found by **forced
  alignment**: a phoneme model ([wav2vec2-lv-60-espeak-cv-ft](https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft),
  Apache-2.0, as [ONNX](https://huggingface.co/sadda-speech/wav2vec2-espeak-ctc)) runs locally with
  onnxruntime, its phonemes are summed into broad classes, and the text (kana from kuromoji readings,
  or spelling) is fitted to them. Measured against ElevenLabs' own timing on 8 sentences: median
  error 19 ms (one model frame is 20 ms); 79% (Japanese) and 91% (English) of characters within 50 ms.
- The model (635 MB) is downloaded once from Hugging Face into `~/.cache/avatarscript/models`
  (or `AVATARSCRIPT_MODEL_DIR`). Audio and text never leave the machine for alignment.
- **Speaking style** (openai, gemini): `instructions` describes the character for every line
  ("You are an energetic 7-year-old boy. Use a high-pitched young child's voice."), and is followed
  by a style for the line's emotion — a default, or your own from `emotionInstructions`
  (`{ "happy": "…" }`). Gemini's prompt is always `### DIRECTOR'S NOTES` (the style) followed by
  `#### TRANSCRIPT` (the text), a form Gemini follows without reading it aloud; text sent alone
  fails on `gemini-2.5-flash-preview-tts` when it is a question.
- Speech that does not say the text — a provider reading extra words, such as its instructions —
  is detected from the alignment, requested once more, and otherwise reported as an error.
- Gemini requests answered with 503 or 429 (an overloaded model) are retried three times, after
  1, 2 and 4 seconds.

An avatar can name its default voice, model and provider options per provider in `avatar.json`,
so a character's speaking style travels with it:

```json
"voice": {
  "gemini": { "voice": "Puck", "options": { "instructions": "You are an energetic 7-year-old boy…" } },
  "openai": { "voice": "verse", "options": { "instructions": "…", "emotionInstructions": { "happy": "…" } } },
  "elevenlabs": { "voice": "<voice id>", "model": "eleven_v3" }
}
```

The CLI's `--voice` and `--model` override the avatar's; its options are used as they are.

## A tool for LLMs, and a GUI Chat Protocol plugin

`manage(input, carrier)` is one tool, `manageAvatarScript`, with three actions: `sing` (the avatar
sings a JingleScript song, from the `audioFile` and `timingFile` that JingleScript's `renderScore`
answers), `speak` (the avatar says a script) and `getGuide` (how to write a script).
`ToolInputSchema` (zod) checks its arguments and `toolInputJsonSchema()` gives them as JSON Schema.
The carrier decides what the model's paths may reach (`readFile`), where videos are kept
(`saveFile`, which never overwrites) and which avatar is used when a call names none (default: the
sample avatar's URL). A result has text for the model and something for a view:

- **`video`**: the video, rendered before the call answers (a data URI, its length and captions).
- **`performance`**, for a carrier that sets `live`: the score, the audio and the voice levels, and
  nothing rendered. The carrier's view shows the avatar itself with the mesh engine, at once. It
  asks for the avatar with `avatarForView(url, carrier)` and, when the user wants a file, for the
  video with `renderPerformance(performance, carrier)`. What a view sends back is checked
  (`PerformanceSchema`), and it may name an avatar only as an https URL and no file at all.

[`gui-plugin/`](gui-plugin) is that tool as a [GUI Chat Protocol](https://github.com/receptron/gui-chat-protocol)
plugin, `@gui-chat-plugin/avatarscript`; see its README for adding it to a host.

`speak` uses the provider the call names, else `AVATARSCRIPT_TTS`, else the first of ElevenLabs,
OpenAI and Gemini whose key is set, and says so when there is none; `sing` needs no key. A script
from a model may not name files (a background image, a font file).

### The avatar live in a page (`avatarscript/player`)

The entry `avatarscript/player` reaches no Node built-in, so a page can load it. It makes a mesh
avatar perform a score against a clock, the way the renderer does frame by frame:

```js
import { createMeshAvatar, parseRig } from "mesh-avatar";
import { avatarRect, createPerformer } from "avatarscript/player";

const rect = avatarRect(rig, width, height, score.view); // where the avatar goes on a width×height stage
const avatar = await createMeshAvatar(canvas, { rig: parseRig(rig), assets, manual: true, padTop: rect.padTop });
const performer = createPerformer(avatar, { score, levels }); // levels: the voice level per frame at 30 fps
let last = performance.now();
requestAnimationFrame(function tick(time) {
  performer.update(audio.currentTime, (time - last) / 1000, !audio.paused && !audio.ended);
  last = time;
  requestAnimationFrame(tick);
});
```

While playing, the mouth, the voice and the cues follow the time; paused, the avatar idles. A jump
of more than half a second is a seek: the emotion in force there is taken, and the motions passed
over are not played. Unlike a video, a live performance is not seeded: blinks differ between plays.

## Scripts

A script is the text to speak with inline direction. Plain `.txt` files are spoken as is.

```text
---
lang: ja
---
[emotion:happy] みなさん、こんにちは！<nod> アニです。
[pause:300ms]
[emotion:surprised] テキストを書くだけで、私がしゃべるんです！<surprise>
```

| Syntax | Meaning |
|---|---|
| `[emotion:NAME]` | `neutral happy sad angry surprised relaxed` from here on; with `eleven_v3` the voice gets a matching emotion tag |
| `[pause:300ms]`, `[pause:1.2s]` | silence |
| `<motion>` | play a motion with the next spoken character (at the end of a line: when the line ends). Mesh avatars: `nod tilt think giggle surprise shy no wink greet` and the idle motions |
| `[gaze:left]`, `*word*` | parsed, not rendered yet |
| `\[ \< \* \\` | literal characters |
| front matter | `lang` (default: detected from the text) |

## Subtitles, background and placement

All of these go in the script's front matter; CLI flags (`--subtitles`, `--no-subtitles`,
`--background`, `--avatar-x`, `--avatar-y`, `--avatar-scale`) and the library's `compile` /
`render` options (`subtitles`, `view`) override them.

```text
---
lang: ja
subtitles: on
subtitle-font: Hiragino Mincho ProN, Noto Serif CJK JP, serif
subtitle-size: 6%
subtitle-color: "#fff8e7"
subtitle-outline: "#5a2a14"
subtitle-background: rgba(0, 0, 0, 0.35)
subtitle-position: bottom
background: stage.png
avatar-x: 68%
avatar-scale: 85%
---
```

| Key | Meaning | Default |
|---|---|---|
| `subtitles` | `on` or `off` | `off` |
| `subtitle-font` | CSS font family list, or a font file (`.ttf`, `.otf`, `.woff`, `.woff2`) | Hiragino / Noto CJK / Yu Gothic, sans-serif |
| `subtitle-size` | `40px`, or a share of the video height (`6%`) | `5.5%` |
| `subtitle-weight` | `normal` or `bold` | `bold` |
| `subtitle-color`, `subtitle-outline`, `subtitle-background` | CSS colours; `none` turns the outline or background off | white, black, `none` |
| `subtitle-position` | `bottom`, `top` or `middle` | `bottom` |
| `subtitle-margin` | distance from the edge, `px` or `%` of the height | `6%` |
| `subtitle-max-width` | share of the video width; longer lines wrap into lines of even length | `90%` |
| `background` | a CSS colour, `transparent` (or any colour with alpha), or an image file (`.png`, `.jpg`, `.webp`, relative to the script; it covers the frame) | `#e9edf2` |
| `avatar-x` | horizontal centre of the avatar, % of the width | `50%` |
| `avatar-y` | bottom edge of the avatar, % of the height | `100%` |
| `avatar-scale` | height of the avatar, % of the height | `100%` |

Subtitles show one sentence at a time, timed by the speech; scores always carry these
`captions`, even when they are not drawn. A see-through background needs an output that keeps
alpha: `-o video.webm` (VP9) or `-o video.mov` (ProRes 4444); MP4 (H.264) is refused. Fonts named by
family must be installed where the video is rendered (Linux usually needs Noto CJK for Japanese);
a font file always works.

## How lip sync works

1. Each segment is synthesized with ElevenLabs `/with-timestamps` (default model `eleven_v3`,
   with `language_code`), which reports when each character is spoken.
2. The timing is corrected against the audio: the voice's onset and offset and the silences at
   punctuation are measured, and the character timeline is stretched to match. (v3 timing can
   start up to 0.4 s late after an emotion tag.)
3. Characters become visemes: Japanese through kana morae (kanji readings from kuromoji),
   Latin-script words through spelling rules, anything else through a generic open/close.
4. The renderer drives the mesh engine frame by frame in headless Chrome, seeded so renders
   repeat exactly, and pipes the frames to ffmpeg.

## Develop

Running from source (`node src/cli.ts …`) bundles the engine from the
[mesh-avatar](https://www.npmjs.com/package/mesh-avatar) development dependency, pinned to an
exact version in package.json. To try engine changes before they are published, point
`--engine <dir>` / `AVATARSCRIPT_MESH_ENGINE` at a
[mesh-avatar-studio](https://github.com/shinshin86/mesh-avatar-studio) checkout.

```sh
yarn install
yarn format   # Prettier
yarn lint     # ESLint, including type-aware rules
yarn test
yarn test:render   # starts headless Chrome: frames, background, lip sync
yarn typecheck
yarn build    # dist/, including the engine bundled from mesh-avatar
scripts/smoke.sh avatars/ani   # pack, install, render (as CI does)
```

CI (`.github/workflows/ci.yml`) runs Prettier, ESLint, the typecheck and build, the tests and the render test on Ubuntu and macOS,
and the package smoke above.

`yarn build` records the engine's package version in `dist/engine/source.json`.

Releasing: both packages (this one and `gui-plugin/`) get the same version in a pull request; on a
clean, up-to-date main, `yarn release` then publishes whichever of them npm does not have at that
version (the library first) and tags `avatarscript@<version>`. `yarn release --dry-run` checks and
packs without publishing.

## License

[MIT](LICENSE). The bundled mesh avatar engine (`dist/engine/`) is
[mesh-avatar](https://www.npmjs.com/package/mesh-avatar) from
[mesh-avatar-studio](https://github.com/shinshin86/mesh-avatar-studio), MIT License,
© Yuki Shindo; its license is included as `dist/engine/LICENSE.mesh-avatar`. The
sample avatar `avatars/ani` (illustration and built layers) is © 2026 receptron, under the same
MIT License.
