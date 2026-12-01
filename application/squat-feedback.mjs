// Provisional cues for reviewing a projected bottom position.
export const coachingHeuristics = {
  depth: { parallelBand: 10, shallowAbove: 30 },
  knee: { deepBelow: 90, limitedAbove: 110 },
  hip: { deepBelow: 90, limitedAbove: 120 },
  torsoReviewAbove: {
    'barbell-front': 35,
    goblet: 40,
    bodyweight: 45,
    'barbell-back': 55
  }
};

const depthObservations = {
  deep: { tone: 'positive', text: 'Good depth. Your hips reach below knee level.' },
  parallel: { tone: 'positive', text: 'Approximately parallel. This meets the default depth goal.' },
  'slightly-shallow': { tone: 'review', text: 'Slightly shallow. Your hips finish above the parallel target.' },
  shallow: { tone: 'review', text: 'Shallow squat. Your hips finish well above the parallel target.' }
};

function numericValue(metric) {
  if (metric?.available && Number.isFinite(metric.value)) return metric.value;
}

function classifyDepth(value, { parallelBand, shallowAbove }) {
  if (value === undefined) return undefined;
  if (value > parallelBand) return 'deep';
  if (value >= -parallelBand) return 'parallel';
  return value >= -shallowAbove ? 'slightly-shallow' : 'shallow';
}

function classifyFlexion(angle, { deepBelow, limitedAbove }) {
  if (angle === undefined) return undefined;
  if (angle < deepBelow) return 'deep';
  return angle > limitedAbove ? 'limited' : 'moderate';
}

function depthRecommendation(depth, knee, hip, torsoStatus) {
  const moreKnee = knee === 'moderate' || knee === 'limited';
  const moreHip = hip === 'limited' || (depth === 'shallow' && hip === 'moderate');
  const joints = [moreKnee ? 'knees' : null, moreHip ? 'hips' : null].filter(Boolean);
  const lowering = depth === 'shallow' ? 'Lower your hips farther toward knee level' : 'Lower your hips a little farther';
  const bend = joints.length ? ` by bending your ${joints.join(' and ')} more during the descent` : '';
  let steady = '';
  if (moreHip && torsoStatus === 'review') steady = ' Keep your torso from tilting farther as you lower.';
  if (moreHip && torsoStatus === 'reasonable') steady = ' Keep your torso steady as you lower.';
  return `${lowering}${bend}.${steady}`;
}

function torsoReviewCue(exercise) {
  if (exercise === 'barbell-back') {
    return 'Compare your lean at the same depth with the same bar placement before adjusting it.';
  }
  return 'Try keeping your chest more upright as you lower.';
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
  if (view !== 'side') return { mainRecommendation: null, observations: [] };

  const depth = classifyDepth(numericValue(measurements.estimatedDepth), heuristics.depth);
  const knee = classifyFlexion(numericValue(measurements.kneeAngle), heuristics.knee);
  const hip = classifyFlexion(numericValue(measurements.hipAngle), heuristics.hip);
  const torso = numericValue(measurements.torsoInclination);
  const torsoLimit = heuristics.torsoReviewAbove[exercise];
  const torsoCanBeReviewed = torso !== undefined && Number.isFinite(torsoLimit);
  const reviewTorso = torsoCanBeReviewed && torso > torsoLimit;
  const torsoStatus = reviewTorso ? 'review' : torsoCanBeReviewed ? 'reasonable' : undefined;
  const needsDepth = depth === 'slightly-shallow' || depth === 'shallow';
  const torsoCue = reviewTorso ? torsoReviewCue(exercise) : null;

  const observations = [
    { topic: 'Squat depth', ...(depth === undefined ? { tone: 'unavailable' } : depthObservations[depth]) }
  ];
  if (torso === undefined) {
    observations.push({ topic: 'Torso inclination', tone: 'unavailable' });
  } else if (reviewTorso) {
    const context = exercise === 'barbell-back'
      ? 'Extra lean can suit a back squat.'
      : 'Torso tilt is worth reviewing for this variation.';
    observations.push({
      topic: 'Torso inclination', tone: 'review', text: needsDepth ? `${context} ${torsoCue}` : context
    });
  } else if (torsoCanBeReviewed) {
    observations.push({
      topic: 'Torso inclination', tone: 'positive', text: 'Torso inclination looks reasonable for this variation.'
    });
  }

  if ([depth, knee, hip, torso].includes(undefined)) {
    observations.push({ topic: 'Landmark quality', tone: 'unavailable', text: landmarkCue(source, measurements) });
  }

  const mainRecommendation = needsDepth ? depthRecommendation(depth, knee, hip, torsoStatus) : torsoCue;
  return { mainRecommendation, observations };
}
