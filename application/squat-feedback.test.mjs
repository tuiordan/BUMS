import test from 'node:test';
import assert from 'node:assert/strict';
import { coachingHeuristics, generateSquatFeedback } from './squat-feedback.mjs';

const measure = value => ({ available: true, value });
const missing = joint => ({ available: false, reason: 'missing-landmark', joint });
const bottom = {
  kneeAngle: measure(85),
  hipAngle: measure(88),
  torsoInclination: measure(25),
  estimatedDepth: measure(20)
};

function review(measurements = bottom, options = {}, heuristics = coachingHeuristics) {
  return generateSquatFeedback({ view: 'side', exercise: 'bodyweight', source: 'automatic', measurements, ...options }, heuristics);
}

const observation = (result, topic) => result.observations.find(item => item.topic === topic);

test('prioritizes depth and gives a combined descent cue for the 66.4 percent above-knee example', () => {
  const result = review({
    kneeAngle: measure(105), hipAngle: measure(104), torsoInclination: measure(28), estimatedDepth: measure(-66.4)
  });
  assert.equal(result.mainRecommendation,
    'Lower your hips farther toward knee level by bending your knees and hips more during the descent. Keep your torso steady as you lower.');
  assert.match(observation(result, 'Squat depth').text, /^Shallow squat/);
  assert.equal(observation(result, 'Squat depth').tone, 'review');
  assert.equal(observation(result, 'Torso inclination').tone, 'positive');
  assert.deepEqual(result.observations.map(item => item.topic), ['Squat depth', 'Torso inclination']);
});

test('classifies signed normalized depth at the unrounded band boundaries', () => {
  for (const [depth, tone, text] of [
    [10.01, 'positive', /^Good depth/],
    [10, 'positive', /^Approximately parallel/],
    [0, 'positive', /^Approximately parallel/],
    [-10, 'positive', /^Approximately parallel/],
    [-10.01, 'review', /^Slightly shallow/],
    [-30, 'review', /^Slightly shallow/],
    [-30.01, 'review', /^Shallow squat/]
  ]) {
    const result = review({ ...bottom, estimatedDepth: measure(depth), hipPosition: measure('level with') });
    assert.equal(observation(result, 'Squat depth').tone, tone);
    assert.match(observation(result, 'Squat depth').text, text);
    assert.equal(Boolean(result.mainRecommendation), tone === 'review');
  }
});

test('cues more knee bend for shallow depth with moderate or limited knee flexion', () => {
  for (const angle of [90, 110, 110.01]) {
    const result = review({ ...bottom, kneeAngle: measure(angle), estimatedDepth: measure(-22) });
    assert.equal(result.mainRecommendation, 'Lower your hips a little farther by bending your knees more during the descent.');
  }
  const deep = review({ ...bottom, kneeAngle: measure(89.99), estimatedDepth: measure(-22) });
  assert.equal(deep.mainRecommendation, 'Lower your hips a little farther.');
});

test('uses hip angle with depth and torso tilt to choose when and how to cue more hip bend', () => {
  for (const [angle, expected] of [[89.99, false], [90, true], [120, true], [120.01, true]]) {
    const result = review({ ...bottom, hipAngle: measure(angle), estimatedDepth: measure(-40) });
    assert.equal(result.mainRecommendation.includes('by bending your hips more'), expected);
  }
  const mildModerate = review({ ...bottom, hipAngle: measure(120), estimatedDepth: measure(-20) });
  assert.equal(mildModerate.mainRecommendation, 'Lower your hips a little farther.');
  const mildLimited = review({ ...bottom, hipAngle: measure(120.01), estimatedDepth: measure(-20), torsoInclination: measure(48) });
  assert.match(mildLimited.mainRecommendation, /bending your hips more.*from tilting farther/);
  assert.equal(observation(mildLimited, 'Hip bend'), undefined);
});

test('makes no unnecessary bend recommendation when the depth goal is already met', () => {
  for (const depth of [-10, 20]) {
    const result = review({ ...bottom, kneeAngle: measure(112), hipAngle: measure(121), estimatedDepth: measure(depth) });
    assert.equal(result.mainRecommendation, null);
    assert.equal(observation(result, 'Squat depth').tone, 'positive');
  }
});

test('reviews torso tilt only above the selected variation threshold and handles back squat lean separately', () => {
  for (const [exercise, limit] of [['barbell-front', 35], ['goblet', 40], ['bodyweight', 45], ['barbell-back', 55]]) {
    const atLimit = review({ ...bottom, torsoInclination: measure(limit) }, { exercise });
    assert.equal(observation(atLimit, 'Torso inclination').tone, 'positive');
    assert.equal(atLimit.mainRecommendation, null);

    const beyond = review({ ...bottom, torsoInclination: measure(limit + 0.01) }, { exercise });
    assert.equal(observation(beyond, 'Torso inclination').tone, 'review');
    assert.match(beyond.mainRecommendation, exercise === 'barbell-back' ? /same bar placement/ : /chest more upright/);
    assert.ok(!observation(beyond, 'Torso inclination').text.includes(beyond.mainRecommendation));
  }
});

test('keeps shallow depth as the single priority while offering a separate torso review cue', () => {
  const result = review({ ...bottom, estimatedDepth: measure(-45), torsoInclination: measure(50), kneeAngle: measure(105) },
    { exercise: 'barbell-front' });
  assert.match(result.mainRecommendation, /^Lower your hips.*bending your knees/);
  assert.match(observation(result, 'Torso inclination').text, /chest more upright/);
  assert.ok(result.observations.length <= 4);
});

test('uses partial valid measurements and avoids inventing a technique cue when all evidence is missing', () => {
  const depthOnly = review({ estimatedDepth: measure(-28), kneeAngle: missing('knee'), torsoInclination: missing('shoulder') });
  assert.equal(depthOnly.mainRecommendation, 'Lower your hips a little farther.');
  assert.equal(observation(depthOnly, 'Torso inclination').tone, 'unavailable');
  assert.match(observation(depthOnly, 'Landmark quality').text, /well-lit side view/);

  const noData = review({ estimatedDepth: measure(NaN) });
  assert.equal(noData.mainRecommendation, null);
  assert.equal(observation(noData, 'Squat depth').tone, 'unavailable');
  assert.equal(observation(noData, 'Landmark quality').tone, 'unavailable');
  assert.ok(noData.observations.length <= 4);

  const torsoOnly = review({ torsoInclination: measure(41) }, { exercise: 'goblet' });
  assert.match(torsoOnly.mainRecommendation, /chest more upright/);
});

test('keeps the manual shoulder cue and flags an inverted torso without inferring lean', () => {
  const manual = review({ ...bottom, hipAngle: missing('shoulder'), torsoInclination: missing('shoulder') }, { source: 'manual' });
  assert.equal(observation(manual, 'Landmark quality').text, 'Mark the shoulder on the same side.');
  assert.equal(manual.mainRecommendation, null);

  const inverted = review({ ...bottom, torsoInclination: { available: false, reason: 'inverted-torso' } });
  assert.equal(observation(inverted, 'Torso inclination').tone, 'unavailable');
  assert.match(observation(inverted, 'Landmark quality').text, /shoulder and hip positions/);
  assert.equal(inverted.mainRecommendation, null);
});

test('allows depth, joint and variation thresholds to be configured', () => {
  const heuristics = {
    ...coachingHeuristics,
    depth: { parallelBand: 5, shallowAbove: 8 },
    knee: { deepBelow: 115, limitedAbove: 125 },
    hip: { deepBelow: 110, limitedAbove: 130 },
    torsoReviewAbove: { goblet: 25 }
  };
  const result = review({ ...bottom, estimatedDepth: measure(-9), kneeAngle: measure(105), hipAngle: measure(104),
    torsoInclination: measure(30) }, { exercise: 'goblet' }, heuristics);
  assert.match(observation(result, 'Squat depth').text, /^Shallow squat/);
  assert.equal(result.mainRecommendation, 'Lower your hips farther toward knee level.');
  assert.equal(observation(result, 'Torso inclination').tone, 'review');
});

test('withholds observations and the main recommendation for front and 45-degree views', () => {
  for (const view of ['front', 'oblique']) {
    assert.deepEqual(review({ ...bottom, estimatedDepth: measure(-70), torsoInclination: measure(60) }, { view }), {
      mainRecommendation: null, observations: []
    });
  }
});
