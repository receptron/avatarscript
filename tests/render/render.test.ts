import { resolve } from "node:path";
import puppeteer, { type Browser } from "puppeteer";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAvatar, type Avatar } from "../../src/avatar.ts";
import { loadEngine } from "../../src/engine.ts";
import { avatarRect, BROWSER_LAUNCH, openAvatarPage, renderBatch, type FramePlan } from "../../src/render-page.ts";
import type { MeshMouth } from "../../src/visemes.ts";
import { resolveView } from "../../src/view.ts";

const ANI = resolve(import.meta.dirname, "../../avatars/ani");
const WIDTH = 640;
const HEIGHT = 360;
const FPS = 30;
const FRAMES = 15; // half a second: long enough for the smoothed mouth to arrive
const SEED = 1;
const BACKGROUND = { hex: "#00ff00", r: 0, g: 255, b: 0 };
const JPEG_TOLERANCE = 24;
const MIN_LUMA_RANGE = 120;
const CHANNEL_DIFF = 40;
const MIN_CHANGED_PIXELS = 50;

const view = resolveView(undefined, { background: BACKGROUND.hex });

type Decoded = { width: number; height: number; rgba: Uint8Array };

const frame = (mouth: MeshMouth): FramePlan => ({ mouth, speaking: false, level: 0, actions: [], caption: null });

let browser: Browser;
let avatar: Avatar;
let engine: string;

/** Renders FRAMES frames on a fresh page with the mouth held at `mouth`; returns the last one, base64. */
async function renderHeld(mouth: MeshMouth): Promise<{ image: string; errors: string[] }> {
  const { page, errors } = await openAvatarPage(browser, { avatar, engine, width: WIDTH, height: HEIGHT, view, seed: SEED });
  try {
    const images = await renderBatch(
      page,
      Array.from({ length: FRAMES }, () => frame(mouth)),
      FPS,
    );
    return { image: images[images.length - 1], errors };
  } finally {
    await page.close();
  }
}

/** Decodes a base64 JPEG or PNG in the browser, to RGBA. */
async function decode(image: string): Promise<Decoded> {
  const page = await browser.newPage();
  try {
    const { width, height, data } = await page.evaluate(async (b64: string) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.drawImage(bitmap, 0, 0);
      return { width: bitmap.width, height: bitmap.height, data: Array.from(ctx.getImageData(0, 0, bitmap.width, bitmap.height).data) };
    }, image);
    return { width, height, rgba: Uint8Array.from(data) };
  } finally {
    await page.close();
  }
}

const offset = (img: Decoded, x: number, y: number) => (y * img.width + x) * 4;
const luma = (img: Decoded, i: number) => 0.299 * img.rgba[i] + 0.587 * img.rgba[i + 1] + 0.114 * img.rgba[i + 2];

const rect = () => {
  const { x, y, w, h } = avatarRect(avatar.rig, WIDTH, HEIGHT, view);
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  return { left, top, right: Math.min(WIDTH, x + w), bottom: Math.min(HEIGHT, y + h) };
};

const rectOffsets = (img: Decoded): number[] => {
  const { left, top, right, bottom } = rect();
  return Array.from({ length: (right - left) * (bottom - top) }, (_, k) => offset(img, left + (k % (right - left)), top + Math.floor(k / (right - left))));
};

beforeAll(async () => {
  [avatar, engine] = await Promise.all([loadAvatar(ANI), loadEngine()]);
  browser = await puppeteer.launch(BROWSER_LAUNCH);
});

afterAll(async () => {
  await browser?.close();
});

describe("render page", () => {
  let closed: Decoded;
  let open: Decoded;

  beforeAll(async () => {
    const [a, b] = [await renderHeld("n"), await renderHeld("a")];
    expect([...a.errors, ...b.errors]).toEqual([]);
    [closed, open] = [await decode(a.image), await decode(b.image)];
  });

  it("draws frames at the requested size", () => {
    expect({ width: closed.width, height: closed.height }).toEqual({ width: WIDTH, height: HEIGHT });
  });

  it("draws the background where the avatar is not", () => {
    const { left } = rect();
    expect(left).toBeGreaterThan(2);
    const i = offset(closed, 2, 2);
    const [r, g, b] = closed.rgba.subarray(i, i + 3);
    expect(Math.max(Math.abs(r - BACKGROUND.r), Math.abs(g - BACKGROUND.g), Math.abs(b - BACKGROUND.b))).toBeLessThan(JPEG_TOLERANCE);
  });

  it("draws the avatar, not a flat canvas", () => {
    const lumas = rectOffsets(closed).map((i) => luma(closed, i));
    const range = lumas.reduce((r, l) => ({ min: Math.min(r.min, l), max: Math.max(r.max, l) }), { min: Infinity, max: -Infinity });
    expect(range.max - range.min).toBeGreaterThan(MIN_LUMA_RANGE);
  });

  it("moves the mouth: an open mouth changes the face on the same seed", () => {
    const changed = rectOffsets(closed).filter((i) => [0, 1, 2].some((c) => Math.abs(closed.rgba[i + c] - open.rgba[i + c]) > CHANNEL_DIFF));
    expect(changed.length, "pixels the open mouth changed").toBeGreaterThan(MIN_CHANGED_PIXELS);
  });
});
