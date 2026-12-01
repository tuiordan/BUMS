import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSquat } from './analysis.mjs';
import { selectSquatLandmarks } from './pose-landmarks.mjs';
import { analyzeSquatFrame } from './squat-measurements.mjs';

const point = (x, y) => ({ x, y });
const standing = {
  shoulder: point(100, 20),
  hip: point(100, 60),
  knee: point(100, 100),
  ankle: point(100, 140)
};
const bent = {
  shoulder: point(30, 40),
  hip: point(60, 80),
  knee: point(100, 50),
  ankle: point(105, 115)
};

function review(points, options = {}) {
  return analyzeSquatFrame({
    width: 240,
    height: 180,
    view: 'side',
    exercise: 'bodyweight',
    source: 'manual',
    candidates: [{ side: null, points }],
    ...options
  });
}

function assertNear(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `Expected ${expected}, received ${actual}`);
}

test('measures a straight hip and a right-angle hip configuration', () => {
  assert.equal(review(standing).measurements.hipAngle.value, 180);
  assertNear(review(bent).measurements.hipAngle.value, 90);
});

test('uses image vertical for upright, inclined and horizontal torso measurements', () => {
  assert.deepEqual(review(standing).measurements.torsoInclination, {
    available: true, value: 0, unit: 'degrees'
  });
  assertNear(review({ ...standing, shoulder: point(60, 20) }).measurements.torsoInclination.value, 45);
  assert.equal(review({ ...standing, shoulder: point(60, 60) }).measurements.torsoInclination.value, 90);
});

test('reports a shoulder below the hip as an inverted torso', () => {
  const { measurements } = review({ ...standing, shoulder: point(120, 80) });
  assert.deepEqual(measurements.torsoInclination, { available: false, reason: 'inverted-torso' });
  assert.equal(measurements.kneeAngle.value, 180);
});

test('reports consistent above, level and below-knee depth and hip position', () => {
  const offsets = [
    { hip: point(60, 20), depth: -60, position: 'above' },
    { hip: point(60, 50), depth: 0, position: 'level with' },
    { hip: point(60, 80), depth: 60, position: 'below' }
  ];
  for (const { hip, depth, position } of offsets) {
    const { measurements } = review({ ...bent, hip });
    assert.deepEqual(measurements.estimatedDepth, { available: true, value: depth, unit: 'percent' });
    assert.equal(measurements.hipPosition.value, position);
  }
});

test('keeps unrounded knee angles and tiny signed depth differences', () => {
  const { measurements } = review({ ...bent, hip: point(60, 50.001) });
  assert.ok(measurements.estimatedDepth.value > 0 && measurements.estimatedDepth.value < 0.1);
  assert.equal(measurements.hipPosition.value, 'below');
  assert.notEqual(measurements.kneeAngle.value, Math.round(measurements.kneeAngle.value));
  assert.equal(Math.round(measurements.kneeAngle.value),
    analyzeSquat(point(60, 50.001), bent.knee, bent.ankle).angle);
});

test('preserves angles and signed depth when the frame is mirrored horizontally', () => {
  const mirrored = Object.fromEntries(Object.entries(bent).map(([joint, { x, y }]) => [joint, point(240 - x, y)]));
  const original = review(bent).measurements;
  const reflection = review(mirrored).measurements;
  for (const metric of ['kneeAngle', 'hipAngle', 'torsoInclination', 'estimatedDepth']) {
    assertNear(reflection[metric].value, original[metric].value);
  }
  assert.equal(reflection.hipPosition.value, original.hipPosition.value);
});

test('preserves measurements under uniform source image scaling', () => {
  const scaled = Object.fromEntries(Object.entries(bent).map(([joint, { x, y }]) => [joint, point(x * 3, y * 3)]));
  const original = review(bent).measurements;
  const resized = review(scaled, { width: 720, height: 540 }).measurements;
  for (const metric of ['kneeAngle', 'hipAngle', 'torsoInclination', 'estimatedDepth']) {
    assertNear(resized[metric].value, original[metric].value);
  }
  assert.equal(resized.hipPosition.value, original.hipPosition.value);
});

test('uses original non-square frame dimensions for hip and torso angles', () => {
  const pose = [];
  pose[11] = { x: 0.375, y: 0.25, visibility: 0.9 };
  pose[23] = { x: 0.5, y: 0.5, visibility: 0.9 };
  pose[25] = { x: 0.625, y: 0.25, visibility: 0.9 };
  const { landmarks } = selectSquatLandmarks(pose, 400, 200);
  const { measurements } = review({
    shoulder: landmarks.leftShoulder,
    hip: landmarks.leftHip,
    knee: landmarks.leftKnee
  }, { width: 400, height: 200 });
  assertNear(measurements.hipAngle.value, 90);
  assertNear(measurements.torsoInclination.value, 45);
});

test('preserves available measurements when the shoulder or ankle is missing', () => {
  const noShoulder = review({ ...bent, shoulder: undefined }).measurements;
  assert.deepEqual(noShoulder.hipAngle, { available: false, reason: 'missing-landmark', joint: 'shoulder' });
  assert.deepEqual(noShoulder.torsoInclination, noShoulder.hipAngle);
  assert.equal(noShoulder.kneeAngle.available, true);
  assert.equal(noShoulder.estimatedDepth.available, true);

  const noAnkle = review({ ...bent, ankle: undefined }).measurements;
  assert.deepEqual(noAnkle.kneeAngle, { available: false, reason: 'missing-landmark', joint: 'ankle' });
  assert.equal(noAnkle.hipAngle.available, true);
  assert.equal(noAnkle.torsoInclination.available, true);
  assert.equal(noAnkle.estimatedDepth.available, true);
});

test('reports non-finite and out-of-frame points with the affected joint', () => {
  const invalid = review({ ...bent, knee: point(Infinity, 50), shoulder: point(-1, 20) }).measurements;
  assert.deepEqual(invalid.estimatedDepth, { available: false, reason: 'invalid-landmark', joint: 'knee' });
  assert.deepEqual(invalid.torsoInclination, { available: false, reason: 'out-of-frame', joint: 'shoulder' });
});

test('rejects coincident and subpixel segments independently', () => {
  const shortShin = review({ ...bent, ankle: point(100.5, 50) }).measurements;
  assert.deepEqual(shortShin.kneeAngle, { available: false, reason: 'short-segment', joints: ['knee', 'ankle'] });
  assert.equal(shortShin.hipAngle.available, true);

  const coincident = review({ ...bent, hip: bent.knee, shoulder: bent.knee }).measurements;
  assert.deepEqual(coincident.estimatedDepth, { available: false, reason: 'short-segment', joints: ['hip', 'knee'] });
  assert.deepEqual(coincident.torsoInclination, { available: false, reason: 'short-segment', joints: ['hip', 'shoulder'] });
  assert.equal(coincident.hipPosition.available, false);
});

test('prefers the tracked leg and uses one side for all metrics, including partial reviews', () => {
  const left = { side: 'left', points: bent };
  const right = { side: 'right', points: { ...standing, shoulder: undefined } };
  const preferred = review({}, { source: 'automatic', candidates: [left, right], preferredSide: 'right' });
  assert.equal(preferred.side, 'right');
  assert.equal(preferred.measurements.kneeAngle.value, 180);
  assert.equal(preferred.measurements.hipAngle.available, false);

  const partialLeft = { side: 'left', points: { ...left.points, ankle: undefined } };
  const partialRight = { side: 'right', points: { ...right.points, ankle: undefined } };
  const partial = review({}, { source: 'automatic', candidates: [partialRight, partialLeft] });
  assert.equal(partial.side, 'left');
  assert.equal(partial.measurements.kneeAngle.available, false);
  assertNear(partial.measurements.hipAngle.value, 90);
});

test('only supplies side-view measurements for the selected side view', () => {
  assert.equal(review(bent).measurements.kneeAngle.available, true);
  for (const view of ['front', 'oblique']) {
    const result = review(bent, { view });
    assert.equal(result.view, view);
    for (const metric of Object.values(result.measurements)) {
      assert.deepEqual(metric, { available: false, reason: 'side-view-required' });
    }
  }
});

test('records each squat variation without changing geometry', () => {
  const reference = review(bent).measurements;
  for (const exercise of ['bodyweight', 'goblet', 'barbell-back', 'barbell-front']) {
    const result = review(bent, { exercise });
    assert.equal(result.exercise, exercise);
    assert.deepEqual(result.measurements, reference);
  }
});
