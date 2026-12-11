import test from 'node:test';
import assert from 'node:assert/strict';
import { createScrollLockController } from './scrollLock';

test('scroll lock controller locks once on first overlay and restores exact scrollY only when all overlays close', () => {
  let currentY = 640;
  const events: string[] = [];

  const controller = createScrollLockController({
    getScrollY: () => currentY,
    applyLock: (y) => {
      events.push(`lock:${y}`);
    },
    releaseLock: (y) => {
      events.push(`unlock:${y}`);
    },
  });

  assert.equal(controller.isLocked(), false);

  controller.acquire('menu-drawer');
  assert.equal(controller.isLocked(), true);
  assert.equal(controller.activeCount(), 1);
  assert.deepEqual(events, ['lock:640']);

  // Duplicate acquire with same token is a no-op
  controller.acquire('menu-drawer');
  assert.equal(controller.activeCount(), 1);

  // Stacked second modal opens while body is fixed (scrollY reads 0)
  currentY = 0;
  controller.acquire('confirm-modal');
  assert.equal(controller.activeCount(), 2);
  assert.deepEqual(events, ['lock:640']);

  // Closing the inner modal keeps background locked
  controller.release('confirm-modal');
  assert.equal(controller.isLocked(), true);
  assert.equal(controller.activeCount(), 1);
  assert.deepEqual(events, ['lock:640']);

  // Closing the last overlay unlocks and restores exact 640px position
  controller.release('menu-drawer');
  assert.equal(controller.isLocked(), false);
  assert.equal(controller.activeCount(), 0);
  assert.deepEqual(events, ['lock:640', 'unlock:640']);

  // Extra release is safely ignored
  controller.release('menu-drawer');
  assert.deepEqual(events, ['lock:640', 'unlock:640']);
});
