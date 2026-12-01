import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSquat } from './analysis.mjs';
import { selectSquatLandmarks } from './pose-landmarks.mjs';

const point = (x, y, visibility = 0.9) => ({ x, y, visibility });

test('converts shoulders and a complete leg to original pixels before measuring a non-square frame', () => {
  const pose = [];
  pose[11] = point(0.25, 0.125);
  pose[12] = point(0.5, 0.125);
  pose[23] = point(0.25, 0.25);
  pose[25] = point(0.5, 0.5);
  pose[27] = point(0.75, 0.25);

  const { landmarks, leg } = selectSquatLandmarks(pose, 400, 200);

  assert.deepEqual(landmarks.leftShoulder, point(100, 25));
  assert.deepEqual(landmarks.rightShoulder, point(200, 25));
  assert.deepEqual(leg, {
    side: 'left',
    points: [point(100, 50), point(200, 100), point(300, 50)]
  });
  assert.deepEqual(analyzeSquat(...leg.points), { angle: 127, position: 'above' });
});

test('chooses the leg whose least visible joint has the higher visibility', () => {
  const pose = [];
  pose[23] = point(0.2, 0.2, 0.99);
  pose[25] = point(0.3, 0.4, 0.99);
  pose[27] = point(0.3, 0.6, 0.6);
  pose[24] = point(0.4, 0.2, 0.8);
  pose[26] = point(0.5, 0.4, 0.8);
  pose[28] = point(0.5, 0.6, 0.8);

  assert.deepEqual(selectSquatLandmarks(pose, 100, 100).leg, {
    side: 'right',
    points: [point(40, 20, 0.8), point(50, 40, 0.8), point(50, 60, 0.8)]
  });
});

test('rejects a low-visibility knee and never combines joints from opposite legs', () => {
  const pose = [];
  pose[23] = point(0.2, 0.2);
  pose[25] = point(0.3, 0.4, 0.49);
  pose[27] = point(0.3, 0.6);
  pose[26] = point(0.5, 0.4);

  const { landmarks, leg } = selectSquatLandmarks(pose, 100, 100);

  assert.equal(landmarks.leftKnee, undefined);
  assert.deepEqual(landmarks.rightKnee, point(50, 40));
  assert.equal(leg, null);
});

test('omits missing, out-of-frame and non-finite landmarks', () => {
  const pose = [];
  pose[23] = point(-0.01, 0.2);
  pose[25] = point(0.3, Number.NaN);
  pose[27] = point(0.3, 1.01);
  pose[26] = { x: 0.5, y: 0.4 };

  assert.deepEqual(selectSquatLandmarks(pose, 100, 100), { landmarks: {}, leg: null });
  assert.deepEqual(selectSquatLandmarks([], 100, 100), { landmarks: {}, leg: null });
});

test('maps heel and forefoot points in source pixels and omits an obscured foot point', () => {
  const pose = [];
  pose[29] = point(0.25, 0.75);
  pose[30] = point(0.5, 0.75);
  pose[31] = point(0.375, 0.875);
  pose[32] = point(0.625, 0.875, 0.4);

  const { landmarks, leg } = selectSquatLandmarks(pose, 400, 200);
  assert.deepEqual(landmarks, {
    leftHeel: point(100, 150),
    rightHeel: point(200, 150),
    leftForefoot: point(150, 175)
  });
  assert.equal(leg, null);
});
