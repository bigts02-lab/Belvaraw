import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActiveSampleIndex,
  resolveSampleStepAction,
  shouldAutoCloseOnScrollPastLastSample,
} from './fullscreenViewerLogic';

describe('Full-screen product sample viewer pure logic', () => {
  it('computes bounded active sample index from scrollTop and viewportHeight', () => {
    assert.equal(computeActiveSampleIndex(0, 900, 4), 0);
    assert.equal(computeActiveSampleIndex(900, 900, 4), 1);
    assert.equal(computeActiveSampleIndex(2680, 900, 4), 3);
    assert.equal(computeActiveSampleIndex(3400, 900, 4), 3);
    assert.equal(computeActiveSampleIndex(-50, 900, 4), 0);
  });

  it('auto-closes only when scroll passes beyond the last sample threshold', () => {
    // 4 samples at 900px each -> last sample sits at scrollTop = 2700px
    assert.equal(
      shouldAutoCloseOnScrollPastLastSample({
        scrollTop: 2700,
        viewportHeight: 900,
        sampleCount: 4,
      }),
      false
    );
    assert.equal(
      shouldAutoCloseOnScrollPastLastSample({
        scrollTop: 2820,
        viewportHeight: 900,
        sampleCount: 4,
      }),
      false
    );
    // Past 2700 + 0.22 * 900 = 2898px -> auto-close triggers
    assert.equal(
      shouldAutoCloseOnScrollPastLastSample({
        scrollTop: 2910,
        viewportHeight: 900,
        sampleCount: 4,
      }),
      true
    );
  });

  it('steps forward through samples and auto-closes when stepping past the last sample', () => {
    assert.deepEqual(resolveSampleStepAction(0, 4, 1), { type: 'goto', index: 1 });
    assert.deepEqual(resolveSampleStepAction(2, 4, 1), { type: 'goto', index: 3 });
    assert.deepEqual(resolveSampleStepAction(3, 4, 1), { type: 'auto_close' });
    assert.deepEqual(resolveSampleStepAction(0, 4, -1), { type: 'stay' });
    assert.deepEqual(resolveSampleStepAction(2, 4, -1), { type: 'goto', index: 1 });
  });
});
