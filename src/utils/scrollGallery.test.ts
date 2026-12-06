import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScrollAutoImageIndex, computeScrollProgress } from './scrollGallery';

test('computeScrollProgress clamps between 0 and 1 across viewport travel', () => {
  assert.equal(computeScrollProgress(900, 400, 900), 0);
  assert.equal(computeScrollProgress(1200, 400, 900), 0);
  assert.equal(computeScrollProgress(-400, 400, 900), 1);
  assert.equal(computeScrollProgress(-700, 400, 900), 1);

  const mid = computeScrollProgress(250, 400, 900);
  assert.equal(mid, 0.5);
});

test('computeScrollAutoImageIndex advances images as user scrolls through section', () => {
  const seen = new Set<number>();
  for (let top = 850; top >= -350; top -= 150) {
    const idx = computeScrollAutoImageIndex({
      rectTop: top,
      rectHeight: 450,
      viewportHeight: 900,
      imageCount: 3,
      staggerOffset: 0,
      autoTick: 0,
    });
    assert.ok(idx >= 0 && idx < 3);
    seen.add(idx);
  }
  assert.equal(seen.size, 3, 'Scrolling across the section should visit all 3 images');
});

test('computeScrollAutoImageIndex respects staggerOffset and autoTick', () => {
  const base = computeScrollAutoImageIndex({
    rectTop: 400,
    rectHeight: 400,
    viewportHeight: 900,
    imageCount: 3,
    staggerOffset: 0,
    autoTick: 0,
  });
  const ticked = computeScrollAutoImageIndex({
    rectTop: 400,
    rectHeight: 400,
    viewportHeight: 900,
    imageCount: 3,
    staggerOffset: 0,
    autoTick: 1,
  });
  assert.equal(ticked, (base + 1) % 3);

  const staggered = computeScrollAutoImageIndex({
    rectTop: 400,
    rectHeight: 400,
    viewportHeight: 900,
    imageCount: 3,
    staggerOffset: 0.34,
    autoTick: 0,
  });
  assert.notEqual(staggered, base);
});
