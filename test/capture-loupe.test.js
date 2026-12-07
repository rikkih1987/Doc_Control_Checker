import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loupeCrop } from '../src/capture-loupe.js';

test('loupe covers a small source region and places the focal point at its centre', () => {
  assert.deepEqual(loupeCrop(800, 400, 100, 80, 40), {
    box: { x: .1, y: .15, width: .05, height: .1 },
    target: { x: 0, y: 0, width: 1, height: 1 },
  });
});
test('loupe fills off-sheet area without shifting the cursor or reading outside the PDF', () => {
  for (const [x, y, tx, ty, cx, cy] of [[0, 0, .5, .5, 0, 0], [800, 400, 0, 0, .975, .95]]) {
    assert.deepEqual(loupeCrop(800, 400, x, y, 40), {
      box: { x: cx, y: cy, width: .025, height: .05 },
      target: { x: tx, y: ty, width: .5, height: .5 },
    });
  }
  assert.equal(loupeCrop(0, 400, 0, 0, 40), null);
  assert.equal(loupeCrop(800, 400, -25, 10, 40), null);
});
