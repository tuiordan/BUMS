import { selectSquatLandmarks, skeletonConnections } from './pose-landmarks.mjs';
import { analyzeSquatFrame } from './squat-measurements.mjs';
import { generateSquatFeedback } from './squat-feedback.mjs';

const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const frame = document.createElement('canvas');
const brush = frame.getContext('2d');
const video = document.querySelector('video');
const videoStatus = get('video-status');
const manualButton = get('manual');
const resetButton = get('reset');
const shoulderButton = get('add-shoulder');
const exerciseSelect = get('exercise');
const viewSelect = get('camera-view');
const cards = document.querySelectorAll('[data-measurement]');
const feedbackLabels = { positive: 'Positive', review: 'Review', info: 'Neutral', unavailable: 'Unavailable' };
const manualJoints = ['hip', 'knee', 'ankle'];
const reviewConnections = [['shoulder', 'hip'], ['hip', 'knee'], ['knee', 'ankle']];
const measurementNotes = {
  kneeAngle: 'Interior angle at the knee.',
  hipAngle: 'Interior angle from the shoulder through the hip to the knee.',
  torsoInclination: 'Angle from image vertical. 0° is upright.',
  estimatedDepth: 'Vertical hip–knee gap as a percentage of projected thigh length.',
  hipPosition: 'Hip landmark height relative to the knee in this frame.'
};

let manualPoints = {};
let markingShoulder = false;
let practice = true;
let trackedFrame;
let videoUrl;
let automatic = false;
let manualNotice = '';
let frameId = 0;
let worker;
let modelReady = false;
let pendingDetection;

function setStatus(message, processing = false) {
  get('spinner').hidden = !processing;
  get('status').textContent = message;
}

function drawSkeleton(points, connections, highlighted = false) {
  const unit = Math.max(1, canvas.width / 640);
  ctx.lineWidth = (highlighted ? 4 : 3) * unit;
  ctx.strokeStyle = highlighted ? '#c4ff64' : '#a8cf82';
  ctx.beginPath();
  for (const [from, to] of connections) {
    const start = points[from];
    const end = points[to];
    if (!start || !end) continue;
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();

  ctx.fillStyle = highlighted ? '#b7ff4e' : '#a8cf82';
  const radius = (highlighted ? 7 : 5) * unit;
  for (const point of Object.values(points)) {
    if (!point) continue;
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function sidePoints(landmarks, side) {
  return {
    shoulder: landmarks[`${side}Shoulder`],
    hip: landmarks[`${side}Hip`],
    knee: landmarks[`${side}Knee`],
    ankle: landmarks[`${side}Ankle`]
  };
}

function reviewFrame(source, candidates, preferredSide) {
  return analyzeSquatFrame({
    width: frame.width,
    height: frame.height,
    exercise: practice ? 'bodyweight' : exerciseSelect.value,
    view: practice ? 'side' : viewSelect.value,
    source,
    candidates,
    preferredSide
  });
}

function unavailableMessage(metric, source) {
  switch (metric.reason) {
    case 'missing-landmark':
      return source === 'manual'
        ? `Add a ${metric.joint} mark.`
        : `The ${metric.joint} is missing or unclear.`;
    case 'invalid-landmark':
      return `The ${metric.joint} position is invalid.`;
    case 'out-of-frame':
      return `The ${metric.joint} is outside the frame.`;
    case 'short-segment':
      return `The ${metric.joints.join(' and ')} positions are too close together.`;
    case 'inverted-torso':
      return 'The shoulder is below the hip in this frame.';
    case 'invalid-frame':
      return 'The source frame dimensions are invalid.';
    case 'side-view-required':
      return 'Select a side view to use this measurement.';
  }
}

function formatMeasurement({ value, unit }) {
  if (unit === 'degrees') return `${Math.round(value)}°`;
  if (unit === 'position') return `${value[0].toUpperCase()}${value.slice(1)} knee`;
  if (value === 0) return '0%';

  const magnitude = Math.abs(value);
  const amount = magnitude < 0.1 ? '<0.1' : magnitude.toFixed(1);
  return `${amount}% ${value > 0 ? 'below' : 'above'}`;
}

function renderFeedback(result) {
  const { mainRecommendation, observations } = generateSquatFeedback(result);
  get('technique-feedback').hidden = !mainRecommendation && observations.length === 0;
  get('main-recommendation').hidden = !mainRecommendation;
  get('recommendation-text').textContent = mainRecommendation ?? '';
  get('feedback-items').replaceChildren(...observations.map(({ topic, tone, text }) => {
    const item = document.createElement('li');
    item.dataset.tone = tone;

    const indicator = document.createElement('span');
    indicator.className = 'feedback-indicator';
    indicator.textContent = feedbackLabels[tone];

    const heading = document.createElement('strong');
    heading.textContent = topic;

    item.append(indicator, heading);
    if (text) {
      const message = document.createElement('p');
      message.textContent = text;
      item.append(message);
    }
    return item;
  }));
}

function renderResults(result) {
  const { view, source, measurements } = result;
  get('results').hidden = false;
  const sideView = view === 'side';
  get('measurement-cards').hidden = !sideView;
  get('view-note').hidden = sideView;
  get('result-context').textContent = practice
    ? 'Side-view practice'
    : `${exerciseSelect.selectedOptions[0].textContent} · ${viewSelect.selectedOptions[0].textContent}`;

  for (const card of cards) {
    const name = card.dataset.measurement;
    const metric = measurements[name];
    card.querySelector('.measurement-value').textContent = metric.available
      ? formatMeasurement(metric)
      : 'Unavailable';
    card.querySelector('.measurement-note').textContent = metric.available
      ? measurementNotes[name]
      : unavailableMessage(metric, source);
  }
  renderFeedback(result);
}

function nextManualJoint() {
  return manualJoints.find(joint => !manualPoints[joint]);
}

function drawManual() {
  ctx.drawImage(frame, 0, 0);
  drawSkeleton(manualPoints, reviewConnections, true);
  const next = nextManualJoint();
  shoulderButton.hidden = Boolean(next || manualPoints.shoulder);
  shoulderButton.disabled = markingShoulder;
  canvas.classList.toggle('manual-marking', Boolean(next || markingShoulder));
  if (next) {
    get('results').hidden = true;
    setStatus(`${manualNotice}Click the ${next} on the frame.`);
    return;
  }

  renderResults(reviewFrame('manual', [{ side: null, points: manualPoints }]));
  setStatus(markingShoulder ? 'Click the shoulder on the same side.' : 'Manually marked frame.');
}

function useManual(message = '') {
  automatic = false;
  trackedFrame = undefined;
  manualNotice = message ? `${message} ` : '';
  manualPoints = {};
  markingShoulder = false;
  manualButton.hidden = true;
  resetButton.hidden = false;
  drawManual();
}

function showAutomaticPose(pose) {
  if (!pose?.length) {
    useManual('No person was detected in this frame. Keep the person in frame with good lighting.');
    return;
  }

  trackedFrame = selectSquatLandmarks(pose, frame.width, frame.height);
  drawAutomatic(true);
}

function drawAutomatic(fallbackWhenEmpty = false) {
  if (!trackedFrame) return;
  const { landmarks, leg } = trackedFrame;
  const candidates = ['left', 'right'].map(side => ({ side, points: sidePoints(landmarks, side) }));
  const result = reviewFrame('automatic', candidates, leg?.side);
  const noMeasurements = Object.values(result.measurements).every(metric => !metric.available);
  if (!Object.keys(landmarks).length || (fallbackWhenEmpty && result.view === 'side' && noMeasurements)) {
    useManual('Automatic detection could not find enough clear joint positions. Keep the joints in frame with good lighting.');
    return;
  }

  ctx.drawImage(frame, 0, 0);
  drawSkeleton(landmarks, skeletonConnections);
  if (result.side && !noMeasurements) {
    drawSkeleton(sidePoints(landmarks, result.side), reviewConnections, true);
    setStatus(`Automatic estimate (${result.side} side).`);
  } else {
    setStatus('Automatically detected landmarks.');
  }
  renderResults(result);
}

function isCurrentCapture(id) {
  return automatic && id === frameId;
}

function finishDetection(id, result) {
  pendingDetection = undefined;
  if (result.state === 'model-unavailable') {
    worker?.terminate();
    worker = undefined;
    modelReady = false;
  }
  if (isCurrentCapture(id)) {
    if (result.state === 'complete') {
      showAutomaticPose(result.pose);
    } else if (result.state === 'model-unavailable') {
      useManual('The automatic pose model could not be loaded.');
    } else {
      useManual('Automatic pose detection could not process this frame.');
    }
  } else {
    detectCurrentFrame();
  }
}

function createPoseWorker() {
  const poseWorker = new Worker(new URL('./pose.mjs', import.meta.url), { type: 'module' });
  poseWorker.onmessage = ({ data }) => {
    if (worker !== poseWorker || data.id !== pendingDetection) return;
    if (data.state === 'detecting') {
      modelReady = true;
      if (isCurrentCapture(data.id)) setStatus('Detecting pose…', true);
      return;
    }
    finishDetection(data.id, data);
  };
  poseWorker.onerror = () => {
    if (worker !== poseWorker) return;
    finishDetection(pendingDetection, { state: 'model-unavailable' });
  };
  return poseWorker;
}

async function detectCurrentFrame() {
  if (!automatic || pendingDetection !== undefined) return;
  const id = frameId;
  pendingDetection = id;
  setStatus(modelReady ? 'Detecting pose…' : 'Loading pose model…', true);

  let image;
  try {
    image = await createImageBitmap(frame);
    if (!isCurrentCapture(id)) {
      image.close();
      pendingDetection = undefined;
      detectCurrentFrame();
      return;
    }
    worker ??= createPoseWorker();
    worker.postMessage({ id, image }, [image]);
  } catch {
    image?.close();
    finishDetection(id, { state: 'detection-failed' });
  }
}

function useFrame(title, detectPose = false) {
  frameId += 1;
  practice = !detectPose;
  canvas.width = frame.width;
  canvas.height = frame.height;
  get('title').textContent = title;
  if (!detectPose) {
    useManual();
    return;
  }

  automatic = true;
  trackedFrame = undefined;
  canvas.classList.remove('manual-marking');
  manualButton.hidden = false;
  resetButton.hidden = true;
  shoulderButton.hidden = true;
  get('results').hidden = true;
  ctx.drawImage(frame, 0, 0);
  setStatus('Preparing automatic pose detection…', true);
  detectCurrentFrame();
}

function sample() {
  frame.width = 640;
  frame.height = 400;
  brush.fillStyle = '#121c17';
  brush.fillRect(0,0,640,400);
  brush.strokeStyle = '#839787';
  brush.lineWidth = 18;
  brush.lineCap = 'round';
  brush.lineJoin = 'round';
  brush.beginPath();
  [[335,100],[250,230],[395,230],[395,345],[440,345]].forEach(([x,y], i) => i ? brush.lineTo(x,y) : brush.moveTo(x,y));
  brush.stroke();
  brush.beginPath();
  brush.arc(350,72,22,0,Math.PI*2);
  brush.stroke();
  brush.fillStyle = '#fff';
  brush.font = '18px sans-serif';
  for (const [name,x,y] of [['Hip',250,230],['Knee',395,230],['Ankle',395,345]]) {
    brush.beginPath(); brush.arc(x,y,5,0,Math.PI*2); brush.fill();
    brush.fillText(name,x+14,y-12);
  }
  useFrame('Practice diagram');
}
canvas.onclick = e => {
  if (automatic) return;
  const joint = markingShoulder ? 'shoulder' : nextManualJoint();
  if (!joint) return;
  const rect = canvas.getBoundingClientRect();
  manualPoints[joint] = {
    x: (e.clientX - rect.left) * canvas.width / rect.width,
    y: (e.clientY - rect.top) * canvas.height / rect.height
  };
  markingShoulder = false;
  drawManual();
};
get('sample').onclick = () => { video.pause(); sample(); };
manualButton.onclick = () => useManual();
resetButton.onclick = () => useManual();
shoulderButton.onclick = () => {
  markingShoulder = true;
  drawManual();
};
for (const select of [exerciseSelect, viewSelect]) {
  select.onchange = () => {
    if (practice) return;
    if (automatic) drawAutomatic();
    else drawManual();
  };
}
get('clip').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(file);
  video.src = videoUrl;
  get('player').hidden = false;
  videoStatus.textContent = '';
};
video.onerror = () => {
  videoStatus.textContent = 'This video could not be opened. Choose a browser-compatible video or use the practice diagram.';
};
get('capture').onclick = () => {
  if (video.error) return;
  if (video.readyState < 2 || video.seeking || !video.videoWidth || !video.videoHeight) {
    videoStatus.textContent = 'Wait until the video frame is visible, then try again.';
    return;
  }
  videoStatus.textContent = '';
  video.pause();
  frame.width = video.videoWidth;
  frame.height = video.videoHeight;
  brush.drawImage(video,0,0);
  useFrame('Your squat frame', true);
  get('title').scrollIntoView({ block: 'start' });
};
sample();
