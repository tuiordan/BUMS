import { measureKneeAngle, relativeHipPosition } from './analysis.mjs';

const metricNames = ['kneeAngle', 'hipAngle', 'torsoInclination', 'estimatedDepth', 'hipPosition'];
const thigh = ['hip', 'knee'];
const shin = ['knee', 'ankle'];
const torso = ['hip', 'shoulder'];
const degreesPerRadian = 180 / Math.PI;

// A segment shorter than one source pixel is unstable for single-frame geometry.
const minimumSegmentLength = 1;

function landmarkIssue(joint, point, width, height) {
  if (!point) return { reason: 'missing-landmark', joint };
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return { reason: 'invalid-landmark', joint };
  }
  if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
    return { reason: 'out-of-frame', joint };
  }
}

function unavailable(reason, details = {}) {
  return { available: false, reason, ...details };
}

function valueIn(value, unit) {
  return { available: true, value, unit };
}

function allUnavailable(reason) {
  return Object.fromEntries(metricNames.map(metric => [metric, unavailable(reason)]));
}

function length(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function angleAt(vertex, first, second) {
  const u = { x: first.x - vertex.x, y: first.y - vertex.y };
  const v = { x: second.x - vertex.x, y: second.y - vertex.y };
  const cross = u.x * v.y - u.y * v.x;
  const dot = u.x * v.x + u.y * v.y;
  return Math.atan2(Math.abs(cross), dot) * degreesPerRadian;
}

function measureSide(points, width, height) {
  const { hip, knee, ankle, shoulder } = points;
  const issues = {
    hip: landmarkIssue('hip', hip, width, height),
    knee: landmarkIssue('knee', knee, width, height),
    ankle: landmarkIssue('ankle', ankle, width, height),
    shoulder: landmarkIssue('shoulder', shoulder, width, height)
  };

  function measure(segments, calculate) {
    for (const [first, second] of segments) {
      const issue = issues[first] ?? issues[second];
      if (issue) return unavailable(issue.reason, { joint: issue.joint });
      if (length(points[first], points[second]) < minimumSegmentLength) {
        return unavailable('short-segment', { joints: [first, second] });
      }
    }
    return calculate();
  }

  return {
    kneeAngle: measure([thigh, shin], () => valueIn(measureKneeAngle(hip, knee, ankle), 'degrees')),
    hipAngle: measure([torso, thigh], () => valueIn(angleAt(hip, shoulder, knee), 'degrees')),
    torsoInclination: measure([torso], () => {
      if (shoulder.y > hip.y) return unavailable('inverted-torso');
      const inclination = Math.atan2(Math.abs(shoulder.x - hip.x), hip.y - shoulder.y);
      return valueIn(inclination * degreesPerRadian, 'degrees');
    }),
    estimatedDepth: measure([thigh], () => valueIn(100 * (hip.y - knee.y) / length(hip, knee), 'percent')),
    hipPosition: measure([thigh], () => valueIn(relativeHipPosition(hip, knee), 'position'))
  };
}

// Each candidate contains named points from one side, or a single set of manual points.
export function analyzeSquatFrame({ width, height, view, exercise, source, candidates, preferredSide }) {
  const context = { view, exercise, source, side: null };
  if (view !== 'side') {
    return { ...context, measurements: allUnavailable('side-view-required') };
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ...context, measurements: allUnavailable('invalid-frame') };
  }

  const results = candidates.map(({ side, points }) => {
    const measurements = measureSide(points, width, height);
    const availableCount = Object.values(measurements).filter(metric => metric.available).length;
    return { side, measurements, availableCount };
  });

  const validKnee = result => result.measurements.kneeAngle.available;
  const partial = results.reduce((best, result) => result.availableCount > best.availableCount ? result : best,
    results[0]);
  const selected = results.find(result => result.side === preferredSide && validKnee(result))
    ?? results.find(validKnee)
    ?? partial;

  return {
    ...context,
    side: selected?.side ?? null,
    measurements: selected?.measurements ?? measureSide({}, width, height)
  };
}
