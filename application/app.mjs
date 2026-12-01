import { analyzeSquat } from './analysis.mjs';
import { selectSquatLandmarks, skeletonConnections } from './pose-landmarks.mjs';

const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const frame = document.createElement('canvas');
const brush = frame.getContext('2d');
const video = document.querySelector('video');
const videoStatus = get('video-status');
const manualButton = get('manual');
const resetButton = get('reset');
const joints = ['hip', 'knee', 'ankle'];

let points = [];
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

function drawDots(jointPoints, radius, color) {
  ctx.fillStyle = color;
  for (const { x, y } of jointPoints) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function drawLeg(legPoints) {
  const unit = Math.max(1, canvas.width / 640);
  ctx.lineWidth = 4 * unit;
  ctx.strokeStyle = '#c4ff64';
  ctx.beginPath();
  legPoints.forEach(({ x, y }, index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
  drawDots(legPoints, 7 * unit, '#b7ff4e');
}

function drawManual() {
  ctx.drawImage(frame, 0, 0);
  drawLeg(points);
  if (points.length < 3) {
    setStatus(`${manualNotice}Click the ${joints[points.length]} on the frame.`);
    return;
  }
  try {
    const { angle, position } = analyzeSquat(...points);
    setStatus(`Knee angle: ${angle}°. Your marked hip is ${position} your marked knee in this frame.`);
  } catch (error) {
    setStatus(`${error.message} Clear markers to try again.`);
  }
}

function useManual(message = '') {
  automatic = false;
  manualNotice = message ? `${message} ` : '';
  points = [];
  canvas.classList.add('manual-marking');
  manualButton.hidden = true;
  resetButton.hidden = false;
  drawManual();
}

function showAutomaticPose(pose) {
  if (!pose?.length) {
    useManual('No person was detected in this frame.');
    return;
  }

  const { landmarks, leg } = selectSquatLandmarks(pose, frame.width, frame.height);
  if (!leg) {
    useManual('Automatic detection could not see the hip, knee, and ankle clearly on the same leg.');
    return;
  }

  let measurement;
  try {
    measurement = analyzeSquat(...leg.points);
  } catch {
    useManual('Automatic detection could not distinguish the joint positions.');
    return;
  }

  ctx.drawImage(frame, 0, 0);
  const unit = Math.max(1, canvas.width / 640);
  ctx.lineWidth = 3 * unit;
  ctx.strokeStyle = '#a8cf82';
  ctx.beginPath();
  for (const [from, to] of skeletonConnections) {
    const start = landmarks[from];
    const end = landmarks[to];
    if (!start || !end) continue;
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();
  drawDots(Object.values(landmarks), 5 * unit, '#a8cf82');
  drawLeg(leg.points);

  const { angle, position } = measurement;
  setStatus(`Automatic estimate (${leg.side} leg). Knee angle: ${angle}°. The detected hip is ${position} the knee in this frame.`);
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
  canvas.width = frame.width;
  canvas.height = frame.height;
  get('title').textContent = title;
  if (!detectPose) {
    useManual();
    return;
  }

  automatic = true;
  canvas.classList.remove('manual-marking');
  manualButton.hidden = false;
  resetButton.hidden = true;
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
  if (automatic || points.length === 3) return;
  const rect = canvas.getBoundingClientRect();
  points.push({x:(e.clientX-rect.left)*canvas.width/rect.width, y:(e.clientY-rect.top)*canvas.height/rect.height});
  drawManual();
};
get('sample').onclick = () => { video.pause(); sample(); };
manualButton.onclick = () => useManual();
resetButton.onclick = () => useManual();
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
