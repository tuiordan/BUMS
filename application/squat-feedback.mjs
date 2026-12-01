// Provisional descriptions and review cues. These are not form standards.
export const coachingHeuristics = {
  flexion: { moderateFrom: 60, deepFrom: 110 },
  torsoReviewFrom: { goblet: 40, 'barbell-front': 40 }
};

const torsoNotes = {
  bodyweight: 'Torso lean varies with stance, balance demands, and body proportions.',
  goblet: 'Goblet squats generally favor a more upright torso.',
  'barbell-back': 'Forward lean is common in back squats, especially with a low bar.',
  'barbell-front': 'Front squats generally favor a more upright torso.'
};

const depthFeedback = {
  below: ['positive', 'Good depth. Your hips reach below knee level.'],
  'level with': ['info', 'Your hips reach approximately parallel.'],
  above: ['review', 'Your hips remain above knee level. Try lowering slightly further if your intended range of motion and mobility allow.']
};

function numericValue(metric) {
  if (metric?.available && Number.isFinite(metric.value)) return metric.value;
}

function flexionBand(angle, { moderateFrom, deepFrom }) {
  const flexion = 180 - angle;
  if (flexion >= deepFrom) return 'Deep';
  if (flexion >= moderateFrom) return 'Moderate';
  return 'Shallow';
}

function unavailable(topic) {
  return { topic, tone: 'unavailable' };
}

function depthPosition({ estimatedDepth, hipPosition }) {
  if (numericValue(estimatedDepth) !== undefined && hipPosition?.available &&
      Object.hasOwn(depthFeedback, hipPosition.value)) {
    return hipPosition.value;
  }
}

function kneeFeedback(angle, position, bands) {
  const topic = 'Knee bend';
  if (angle === undefined) return unavailable(topic);

  const bend = flexionBand(angle, bands);
  if (position === 'above' && bend === 'Shallow') {
    return { topic, tone: 'review', text: 'Shallow knee bend. Let your knees bend a little more if you want more depth.' };
  }
  const context = position === 'above' ? ' Use hip height to check depth.' : '';
  return { topic, tone: 'info', text: `${bend} knee bend.${context}` };
}

function torsoFeedback(angle, kneeAngle, exercise, heuristics) {
  const topic = 'Torso inclination';
  if (angle === undefined) return unavailable(topic);

  const reviewFrom = heuristics.torsoReviewFrom[exercise];
  const bent = kneeAngle !== undefined && 180 - kneeAngle >= heuristics.flexion.moderateFrom;
  if (bent && Number.isFinite(reviewFrom) && angle >= reviewFrom) {
    return { topic, tone: 'review', text: 'Try keeping your chest more upright.' };
  }
  const text = Object.hasOwn(torsoNotes, exercise) ? torsoNotes[exercise] : torsoNotes.bodyweight;
  return { topic, tone: 'info', text };
}

function landmarkCue(source, measurements) {
  const missing = Object.values(measurements).filter(metric => !metric?.available);
  if (missing.some(metric => metric?.reason === 'inverted-torso')) {
    return 'Check the shoulder and hip positions in a level side view.';
  }
  if (source === 'manual') {
    if (missing.length && missing.every(metric => metric?.reason === 'missing-landmark' && metric.joint === 'shoulder')) {
      return 'Mark the shoulder on the same side.';
    }
    return 'Re-mark distinct joint centers on one side.';
  }
  return 'Use a level, well-lit side view with the joints in frame.';
}

export function generateSquatFeedback({ view, exercise, source, measurements = {} }, heuristics = coachingHeuristics) {
  if (view !== 'side') return [];

  const position = depthPosition(measurements);
  const kneeAngle = numericValue(measurements.kneeAngle);
  const hipAngle = numericValue(measurements.hipAngle);
  const torsoAngle = numericValue(measurements.torsoInclination);
  const depth = depthFeedback[position];
  const feedback = [
    depth ? { topic: 'Squat depth', tone: depth[0], text: depth[1] } : unavailable('Squat depth'),
    kneeFeedback(kneeAngle, position, heuristics.flexion),
    hipAngle === undefined ? unavailable('Hip bend') : {
      topic: 'Hip bend', tone: 'info', text: `${flexionBand(hipAngle, heuristics.flexion)} hip flexion at the bottom.`
    },
    torsoFeedback(torsoAngle, kneeAngle, exercise, heuristics)
  ];

  if (feedback.some(item => item.tone === 'unavailable')) {
    feedback.push({ topic: 'Landmark quality', tone: 'review', text: landmarkCue(source, measurements) });
  }
  return feedback;
}
