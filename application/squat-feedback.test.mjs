import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSquatFeedback } from './squat-feedback.mjs';

const measure = value => ({ available: true, value });
const missingJoint = joint => ({ available: false, reason: 'missing-landmark', joint });
const complete = {
  kneeAngle: measure(110),
  hipAngle: measure(120),
  torsoInclination: measure(25),
  estimatedDepth: measure(20),
  hipPosition: measure('below')
};

function review(measurements = complete, options = {}) {
  return generateSquatFeedback({ view: 'side', exercise: 'bodyweight', source: 'automatic', measurements, ...options });
}

const byTopic = (feedback, topic) => feedback.find(item => item.topic === topic);

test('reports projected bend from straight and valid zero-valued angles deterministically', () => {
  const feedback = review({ ...complete, torsoInclination: measure(0) });
  assert.deepEqual(feedback, review({ ...complete, torsoInclination: measure(0) }));
  assert.match(byTopic(feedback, 'Knee bend').text, /70°.*intended bottom position/);
  assert.match(byTopic(feedback, 'Hip bend').text, /60°.*hips and knees/);
  assert.match(byTopic(feedback, 'Torso inclination').text, /0° from image vertical/);
  assert.match(byTopic(review({ ...complete, kneeAngle: measure(180) }), 'Knee bend').text, /0° of knee bend/);
});

test('changes the torso comparison cue for each variation without grading lean', () => {
  const cues = {
    bodyweight: /arms in the same position/,
    goblet: /weight in the same position at your chest/,
    'barbell-back': /same back-rack bar placement/,
    'barbell-front': /consistent front-rack position/
  };

  for (const [exercise, cue] of Object.entries(cues)) {
    const feedback = review({ ...complete, torsoInclination: measure(65) }, { exercise });
    const torso = byTopic(feedback, 'Torso inclination');
    assert.equal(torso.tone, 'info');
    assert.match(torso.text, /65° from image vertical/);
    assert.match(torso.text, cue);
  }
});

test('compares depth with the intended range for above, level, and below-knee hip positions', () => {
  for (const [position, depth, tone, cue] of [
    ['above', -20, 'review', /If you intended/],
    ['level with', 0, 'positive', /If that was your target/],
    ['below', 20, 'info', /range you intended/]
  ]) {
    const feedback = review({ ...complete, hipPosition: measure(position), estimatedDepth: measure(depth) });
    const item = byTopic(feedback, 'Squat depth');
    assert.equal(item.tone, tone);
    assert.ok(item.text.includes(`${position} the knee`));
    assert.match(item.text, cue);
  }
});

test('recognizes a complete frame as a usable reference without issuing a form grade', () => {
  const quality = byTopic(review(), 'Landmark quality');
  assert.equal(quality.tone, 'positive');
  assert.match(quality.text, /All five measurements are available.*same angle/);
});

test('keeps knee and depth feedback when automatic shoulder landmarks are missing', () => {
  const feedback = review({
    ...complete, hipAngle: missingJoint('shoulder'), torsoInclination: missingJoint('shoulder')
  });
  assert.deepEqual(feedback.map(item => item.topic), ['Knee bend', 'Squat depth', 'Landmark quality']);
  const quality = byTopic(feedback, 'Landmark quality');
  assert.equal(quality.tone, 'review');
  assert.match(quality.text, /level, well-lit side view/);
});

test('keeps hip and torso feedback without an ankle and emits only a quality cue without measurements', () => {
  const feedback = review({ ...complete, kneeAngle: missingJoint('ankle') });
  assert.deepEqual(feedback.map(item => item.topic), ['Hip bend', 'Torso inclination', 'Squat depth', 'Landmark quality']);
  assert.deepEqual(review({}).map(item => item.topic), ['Landmark quality']);
});

test('suggests the optional shoulder when only manual shoulder measurements are unavailable', () => {
  const feedback = review({
    ...complete, hipAngle: missingJoint('shoulder'), torsoInclination: missingJoint('shoulder')
  }, { source: 'manual' });
  assert.deepEqual(byTopic(feedback, 'Landmark quality'), {
    topic: 'Landmark quality', tone: 'info',
    text: 'Add a shoulder mark on the same side to review hip bend and torso tilt.'
  });
  const invalid = review({ ...complete, kneeAngle: { available: false, reason: 'short-segment' } }, { source: 'manual' });
  assert.match(byTopic(invalid, 'Landmark quality').text, /distinct, visible joint center/);
});

test('withholds torso feedback and describes what to check when the torso is inverted', () => {
  const feedback = review({ ...complete, torsoInclination: { available: false, reason: 'inverted-torso' } });
  assert.equal(byTopic(feedback, 'Torso inclination'), undefined);
  assert.match(byTopic(feedback, 'Landmark quality').text, /shoulder and hip positions/);
});

test('withholds all technique feedback for front and 45-degree views', () => {
  for (const view of ['front', 'oblique']) {
    assert.deepEqual(review(complete, { view }), []);
    assert.deepEqual(review({}, { view }), []);
  }
});
