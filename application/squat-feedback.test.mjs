import test from 'node:test';
import assert from 'node:assert/strict';
import { coachingHeuristics, generateSquatFeedback } from './squat-feedback.mjs';

const measure = value => ({ available: true, value });
const missingJoint = joint => ({ available: false, reason: 'missing-landmark', joint });
const bottom = {
  kneeAngle: measure(65),
  hipAngle: measure(85),
  torsoInclination: measure(25),
  estimatedDepth: measure(20),
  hipPosition: measure('below')
};

function review(measurements = bottom, options = {}, heuristics = coachingHeuristics) {
  return generateSquatFeedback({ view: 'side', exercise: 'bodyweight', source: 'automatic', measurements, ...options }, heuristics);
}

const byTopic = (feedback, topic) => feedback.find(item => item.topic === topic);

test('describes knee and hip flexion using unrounded angles and inclusive band boundaries', () => {
  for (const [angle, band] of [[180, 'Shallow'], [120.1, 'Shallow'], [120, 'Moderate'], [70.1, 'Moderate'], [70, 'Deep']]) {
    const feedback = review({ ...bottom, kneeAngle: measure(angle), hipAngle: measure(angle) });
    assert.equal(byTopic(feedback, 'Knee bend').text, `${band} knee bend.`);
    assert.equal(byTopic(feedback, 'Hip bend').text, `${band} hip flexion at the bottom.`);
    assert.equal(byTopic(feedback, 'Landmark quality'), undefined);
  }
});

test('considers hip height before suggesting more knee bend', () => {
  const shallow = { ...bottom, kneeAngle: measure(165) };
  const above = { hipPosition: measure('above'), estimatedDepth: measure(-30) };
  const cue = byTopic(review({ ...shallow, ...above }), 'Knee bend');
  assert.equal(cue.tone, 'review');
  assert.match(cue.text, /more if you want more depth/);
  assert.equal(byTopic(review(shallow), 'Knee bend').tone, 'info');
  assert.equal(byTopic(review({ ...bottom, ...above }), 'Knee bend').text, 'Deep knee bend. Use hip height to check depth.');
});

test('uses the specified depth wording and colors for all three hip positions', () => {
  for (const [position, depth, tone, text] of [
    ['below', 20, 'positive', 'Good depth. Your hips reach below knee level.'],
    ['level with', 0, 'info', 'Your hips reach approximately parallel.'],
    ['above', -30, 'review', 'Your hips remain above knee level. Try lowering slightly further if your intended range of motion and mobility allow.']
  ]) {
    const feedback = review({ ...bottom, hipPosition: measure(position), estimatedDepth: measure(depth) });
    assert.deepEqual(byTopic(feedback, 'Squat depth'), { topic: 'Squat depth', tone, text });
  }
});

test('uses variation-specific torso cues and reserves chest cues for bent front or goblet frames', () => {
  const neutralNotes = {
    bodyweight: /stance, balance demands, and body proportions/,
    goblet: /Goblet squats generally favor a more upright torso/,
    'barbell-back': /especially with a low bar/,
    'barbell-front': /Front squats generally favor a more upright torso/
  };
  for (const [exercise, note] of Object.entries(neutralNotes)) {
    const standing = { ...bottom, kneeAngle: measure(172), torsoInclination: measure(50) };
    const upright = review({ ...bottom, torsoInclination: measure(0) }, { exercise });
    assert.match(byTopic(upright, 'Torso inclination').text, note);
    assert.equal(byTopic(review(standing, { exercise }), 'Torso inclination').tone, 'info');

    const pronounced = { ...bottom, torsoInclination: measure(40) };
    const torso = byTopic(review(pronounced, { exercise }), 'Torso inclination');
    if (exercise === 'goblet' || exercise === 'barbell-front') {
      assert.equal(torso.tone, 'review');
      assert.equal(torso.text, 'Try keeping your chest more upright.');
    } else {
      assert.equal(torso.tone, 'info');
      assert.match(torso.text, note);
    }
  }
});

test('allows the provisional flexion bands and torso review angles to be configured', () => {
  const heuristics = { flexion: { moderateFrom: 55, deepFrom: 105 }, torsoReviewFrom: { goblet: 35 } };
  const measurements = { ...bottom, kneeAngle: measure(123), torsoInclination: measure(36) };
  const feedback = review(measurements, { exercise: 'goblet' }, heuristics);
  assert.equal(byTopic(feedback, 'Knee bend').text, 'Moderate knee bend.');
  assert.equal(byTopic(feedback, 'Torso inclination').tone, 'review');
  assert.equal(byTopic(review(measurements, { exercise: 'goblet' }), 'Torso inclination').tone, 'info');
});

test('marks only the affected measurements unavailable and gives one automatic landmark cue', () => {
  const feedback = review({
    ...bottom, hipAngle: missingJoint('shoulder'), torsoInclination: missingJoint('shoulder')
  });
  assert.equal(byTopic(feedback, 'Knee bend').tone, 'info');
  assert.equal(byTopic(feedback, 'Squat depth').tone, 'positive');
  assert.deepEqual(feedback.filter(item => item.tone === 'unavailable').map(item => item.topic),
    ['Hip bend', 'Torso inclination']);
  assert.equal(feedback.filter(item => item.topic === 'Landmark quality').length, 1);
  assert.match(byTopic(feedback, 'Landmark quality').text, /well-lit side view/);
});

test('adapts the landmark cue for manual omissions and inverted torso points', () => {
  const manual = review({
    ...bottom, hipAngle: missingJoint('shoulder'), torsoInclination: missingJoint('shoulder')
  }, { source: 'manual' });
  assert.equal(byTopic(manual, 'Landmark quality').text, 'Mark the shoulder on the same side.');

  const inverted = review({ ...bottom, torsoInclination: { available: false, reason: 'inverted-torso' } });
  assert.equal(byTopic(inverted, 'Torso inclination').tone, 'unavailable');
  assert.match(byTopic(inverted, 'Landmark quality').text, /shoulder and hip positions/);
});

test('keeps valid hip feedback and withholds chest cues without a usable knee angle', () => {
  const feedback = review({ ...bottom, kneeAngle: missingJoint('ankle'), torsoInclination: measure(55) }, { exercise: 'goblet' });
  assert.equal(byTopic(feedback, 'Knee bend').tone, 'unavailable');
  assert.equal(byTopic(feedback, 'Hip bend').tone, 'info');
  assert.equal(byTopic(feedback, 'Torso inclination').tone, 'info');
  assert.equal(review({}).filter(item => item.tone === 'unavailable').length, 4);
  assert.equal(byTopic(review({ ...bottom, estimatedDepth: measure(NaN) }), 'Squat depth').tone, 'unavailable');
});

test('withholds technique feedback for front and 45-degree views', () => {
  for (const view of ['front', 'oblique']) {
    assert.deepEqual(review(bottom, { view }), []);
    assert.deepEqual(review({}, { view }), []);
  }
});
