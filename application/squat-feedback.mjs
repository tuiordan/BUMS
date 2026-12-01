const torsoCues = {
  bodyweight: 'To review forward lean, compare frames at the same depth with your arms in the same position.',
  goblet: 'To review forward lean, compare frames at the same depth with the weight in the same position at your chest.',
  'barbell-back': 'To review forward lean, compare frames at the same depth with the same back-rack bar placement.',
  'barbell-front': 'To review forward lean, compare frames at the same depth with a consistent front-rack position.'
};

const depthFeedback = {
  above: {
    tone: 'review',
    text: 'Your hip is above the knee in this frame. If you intended a deeper squat, check your lowest frame against that target.'
  },
  'level with': {
    tone: 'positive',
    text: 'Your hip is level with the knee in this frame. If that was your target, compare other captures with this position.'
  },
  below: {
    tone: 'info',
    text: 'Your hip is below the knee in this frame. Compare this position with the range you intended.'
  }
};

function angleValue(metric) {
  if (metric?.available && Number.isFinite(metric.value)) return metric.value;
}

function landmarkFeedback(source, measurements) {
  const { kneeAngle, hipAngle, torsoInclination, estimatedDepth, hipPosition } = measurements;
  const missing = [kneeAngle, hipAngle, torsoInclination, estimatedDepth, hipPosition]
    .filter(metric => !metric?.available);

  if (!missing.length) {
    return {
      topic: 'Landmark quality', tone: 'positive',
      text: 'All five measurements are available. Use this frame as a reference when reviewing another frame from the same angle.'
    };
  }

  if (source === 'manual' && missing.every(metric =>
    metric?.reason === 'missing-landmark' && metric.joint === 'shoulder')) {
    return {
      topic: 'Landmark quality', tone: 'info',
      text: 'Add a shoulder mark on the same side to review hip bend and torso tilt.'
    };
  }

  let text = 'Use a level, well-lit side view with all the joints in frame. Mark unclear joints manually if needed.';
  if (missing.some(metric => metric?.reason === 'inverted-torso')) {
    text = 'Check the shoulder and hip positions in an upright side view before comparing torso tilt.';
  } else if (source === 'manual') {
    text = 'Clear markers and place each mark on a distinct, visible joint center on the same side.';
  }
  return { topic: 'Landmark quality', tone: 'review', text };
}

export function generateSquatFeedback({ view, exercise, source, measurements = {} }) {
  if (view !== 'side') return [];

  const feedback = [];
  const kneeAngle = angleValue(measurements.kneeAngle);
  if (kneeAngle !== undefined) {
    feedback.push({
      topic: 'Knee bend', tone: 'info',
      text: `About ${Math.round(180 - kneeAngle)}° of knee bend from straight. Compare a standing frame with your intended bottom position to review your range.`
    });
  }

  const hipAngle = angleValue(measurements.hipAngle);
  if (hipAngle !== undefined) {
    feedback.push({
      topic: 'Hip bend', tone: 'info',
      text: `About ${Math.round(180 - hipAngle)}° of hip bend from straight. At your intended bottom position, check how much your hips and knees each bend.`
    });
  }

  const inclination = angleValue(measurements.torsoInclination);
  if (inclination !== undefined) {
    const cue = torsoCues[exercise] ?? torsoCues.bodyweight;
    feedback.push({
      topic: 'Torso inclination', tone: 'info',
      text: `Your torso tilts ${Math.round(inclination)}° from image vertical. ${cue}`
    });
  }

  const position = measurements.hipPosition;
  if (position?.available && Object.hasOwn(depthFeedback, position.value)) {
    feedback.push({ topic: 'Squat depth', ...depthFeedback[position.value] });
  }

  feedback.push(landmarkFeedback(source, measurements));
  return feedback;
}
