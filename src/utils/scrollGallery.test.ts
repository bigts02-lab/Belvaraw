import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScrollAutoImageIndex,
  computeScrollProgress,
  SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS,
  shouldCommitImageAdvance,
} from './scrollGallery';

test('computeScrollProgress clamps between 0 and 1 across viewport travel', () => {
  assert.equal(computeScrollProgress(900, 400, 900), 0);
  assert.equal(computeScrollProgress(1200, 400, 900), 0);
  assert.equal(computeScrollProgress(-400, 400, 900), 1);
  assert.equal(computeScrollProgress(-700, 400, 900), 1);

  const mid = computeScrollProgress(250, 400, 900);
  assert.equal(mid, 0.5);
});

test('computeScrollAutoImageIndex changes calmly rather than rapidly cycling on scroll', () => {
  let transitions = 0;
  let prev = computeScrollAutoImageIndex({
    rectTop: 850,
    rectHeight: 450,
    viewportHeight: 900,
    imageCount: 4,
    staggerOffset: 0,
    autoTick: 0,
  });

  for (let top = 750; top >= -350; top -= 100) {
    const idx = computeScrollAutoImageIndex({
      rectTop: top,
      rectHeight: 450,
      viewportHeight: 900,
      imageCount: 4,
      staggerOffset: 0,
      autoTick: 0,
    });
    assert.ok(idx >= 0 && idx < 4);
    if (idx !== prev) {
      transitions += 1;
      prev = idx;
    }
  }

  // Calm scroll pass should transition gently (1 to 2 times max), never rapidly flickering 4+ times
  assert.ok(
    transitions >= 1 && transitions <= 2,
    `Expected 1-2 calm transitions across full viewport scroll, got ${transitions}`
  );
});

test('shouldCommitImageAdvance enforces cooldown between rapid scroll changes', () => {
  assert.equal(shouldCommitImageAdvance(0, 1000), true);
  assert.equal(shouldCommitImageAdvance(1000, 1500), false);
  assert.equal(
    shouldCommitImageAdvance(1000, 1000 + SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS - 1),
    false
  );
  assert.equal(
    shouldCommitImageAdvance(1000, 1000 + SCROLL_IMAGE_MIN_CHANGE_INTERVAL_MS),
    true
  );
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
