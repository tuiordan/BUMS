import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSquat } from './analysis.mjs';

test('a horizontal thigh and vertical shin give 90 degrees and level landmarks', () => {
  assert.deepEqual(analyzeSquat({x:1,y:2}, {x:4,y:2}, {x:4,y:8}),
    { angle:90, position:'level with' });
});
test('overlapping knee and ankle cannot produce an angle', () => {
  assert.throws(() => analyzeSquat({x:1,y:2}, {x:4,y:2}, {x:4,y:2}), /distinct/);
});
