# Frame-level render test (#19)

## Problem

`package-smoke` is the only render check, and it runs on ubuntu only. All it asks is that a frame is
not blank, so a lip sync that stops moving the mouth, or a backdrop that stops being drawn, still
passes. The `test` matrix (ubuntu + macOS) never starts a browser.

## Change

- `tests/render/render.test.ts`, run by `yarn test:render` through `vitest.render.config.ts`.
  Kept out of `yarn test` so the unit tests stay browser-free, as this repo's CLAUDE.md requires.
- It opens the render page (`openAvatarPage`) with the bundled engine and `avatars/ani` on a flat
  green background, then renders the same number of frames on two pages with the same seed.
  One page holds the mouth closed (`n`) and the other holds it open (`a`). Frames are decoded in
  the browser. The test checks:
  1. the frame size, and no page errors
  2. the background colour at a point outside the avatar
  3. that the avatar is not blank (a wide luma range inside its rect)
  4. that the open-mouth frame differs from the closed one inside the avatar's rect: lip sync
     reaches the picture
- CI: a `render` job on ubuntu + macOS installs Chrome (the ubuntu job also re-allows Chrome's
  sandbox, as `package-smoke` does) and runs `yarn test:render`.

## Verification

- Green locally and in CI.
- Break each property and watch it go red: `holdMouth` ignored, backdrop not drawn, avatar not
  drawn, a missing browser.
