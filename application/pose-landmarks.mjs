const landmarkIndices = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftForefoot: 31,
  rightForefoot: 32
};

export const skeletonConnections = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['rightHip', 'rightKnee'],
  ['leftKnee', 'leftAnkle'],
  ['rightKnee', 'rightAnkle'],
  ['leftAnkle', 'leftHeel'],
  ['rightAnkle', 'rightHeel'],
  ['leftHeel', 'leftForefoot'],
  ['rightHeel', 'rightForefoot'],
  ['leftAnkle', 'leftForefoot'],
  ['rightAnkle', 'rightForefoot']
];

const legJoints = {
  left: ['leftHip', 'leftKnee', 'leftAnkle'],
  right: ['rightHip', 'rightKnee', 'rightAnkle']
};

// Initial visibility threshold for this prototype's overlay and measurements.
const minimumVisibility = 0.5;

function isInFrame(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

export function selectSquatLandmarks(pose, width, height) {
  const landmarks = {};
  for (const [name, index] of Object.entries(landmarkIndices)) {
    const point = pose[index];
    if (point && isInFrame(point.x) && isInFrame(point.y) &&
        isInFrame(point.visibility) && point.visibility >= minimumVisibility) {
      landmarks[name] = {
        x: point.x * width,
        y: point.y * height,
        visibility: point.visibility
      };
    }
  }

  let leg = null;
  let bestVisibility = 0;
  for (const [side, joints] of Object.entries(legJoints)) {
    const points = joints.map(joint => landmarks[joint]);
    if (points.some(point => !point)) continue;
    const visibility = Math.min(...points.map(point => point.visibility));
    if (visibility > bestVisibility) {
      leg = { side, points };
      bestVisibility = visibility;
    }
  }
  return { landmarks, leg };
}
