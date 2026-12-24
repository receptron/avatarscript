# ChangeLog

## 0.7.2 (2026-12-24)

- **Renders on a machine without a GPU again**: Chrome 159 no longer falls back to its software
  renderer by itself, so a render failed with "WebGL2 is not available". The renderer now asks
  for it when it starts the browser.
- **mesh-avatar 0.9.0**: the bundled mesh engine moves to 0.9.0.
- The `ani` avatar in this repository has drawn expressions for sad, angry and surprised (the
  avatars are not part of the npm package).
- The plugin needs avatarscript 0.7.2.

## 0.7.1 (2026-12-05)

- **puppeteer 26**: the renderer moves from puppeteer 25 to 26 (Chrome 158), the same major as
  mulmocast and mulmocast-vision, so a consumer installs one puppeteer and one Chrome. The
  puppeteer APIs avatarscript calls are unchanged by 26.
- Dev tooling: eslint 10.16, typescript-eslint 8.74 and eslint-plugin-sonarjs 4.2.3, which clears
  `yarn audit`.

## 0.7.0 (2026-11-20)

- **The avatar performs live**: a carrier whose view can call back (`live`; the plugin's
  `liveAvatar`) gets a performance instead of a video: the score, the audio and the voice
  levels. The view draws the avatar itself with the mesh engine, following the audio, so the call
  answers at once and a card is about a tenth of the size. A video is rendered only when the user
  downloads one (`renderPerformance`). Other carriers get the video as before.
- **`avatarscript/player`**: a browser entry (no Node built-in) with `createPerformer`, which makes
  a mesh avatar perform a score against a clock, and the stage geometry. The renderer plans its
  frames with the same functions (`momentAt`, `cueActions`).
- **Plugin**: the card and its preview take their text colour from the host instead of following
  the system's colour scheme, so they read on a light host under a dark system and the reverse.

## 0.6.0 (2026-11-20)

- **An avatar that sings a JingleScript song**: `compileSong` turns a JingleScript timing map
  (`jinglescript-timing/1`) into a score whose mouth follows the lyric syllables, and
  `avatarscript sing --audio … --timing …` makes the video. No speech is synthesized or aligned,
  and JingleScript is not a dependency.
- **A tool for LLMs**: `manage()` (`manageAvatarScript`: `sing`, `speak`, `getGuide`), with its
  zod input schema and JSON Schema.
- **GUI Chat Protocol plugin**: `gui-plugin/`, published as `@gui-chat-plugin/avatarscript`, carries
  the tool and shows the video in a player.

## 0.5.0 (2026-10-14)

- **Bundled example scripts** (#8, fixes #7): the sample scripts `examples/*.avs` now ship in the
  package, and `--script example:<name>` reads one (`hello-ja`, `hello-en`, `subtitles-ja`), so
  `npx avatarscript make --avatar <avatar URL> --script example:hello-ja ...` works with nothing
  but npx. `--help` lists the bundled scripts; an unknown name fails with the list. The score
  records `example:<name>` as its script.
- **README** (#8): the first command-line example is npx-only, followed by a note that
  `npx avatarscript` does not work inside a clone of the repository (even after a build) and what
  to run there instead.
- **Development** (#10): yarn is the only package manager (`package-lock.json` removed); `vite` is
  an explicit devDependency, since yarn v1 does not install vitest's peer dependency.
- **CI** (#9): `actions/checkout` and `actions/setup-node` v7; checks and the package smoke on
  Node 24; tests on Node 22 and 24 on both ubuntu and macOS.
