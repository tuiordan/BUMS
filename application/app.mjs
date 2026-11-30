import { analyzeSquat } from './analysis.mjs';
const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const frame = document.createElement('canvas');
const brush = frame.getContext('2d');
const video = document.querySelector('video');
let points = [];
let videoUrl;
const joints = ['hip', 'knee', 'ankle'];

function draw() {
  ctx.drawImage(frame, 0, 0);
  const unit = Math.max(1, canvas.width / 640);
  ctx.lineWidth = 4 * unit;
  ctx.strokeStyle = '#c4ff64';
  ctx.beginPath();
  points.forEach(({x,y}, i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.stroke();
  points.forEach(({x,y}) => {
    ctx.beginPath();
    ctx.arc(x,y,7*unit,0,2*Math.PI);
    ctx.fillStyle = '#b7ff4e';
    ctx.fill();
  });
  if (points.length < 3) {
    get('status').textContent = 'Click the ' + joints[points.length] + ' on the frame.';
    return;
  }
  try {
    const { angle, position } = analyzeSquat(...points);
    get('status').textContent = 'Knee angle: ' + angle + '°. Your marked hip is ' + position + ' your marked knee in this frame.';
  } catch (error) {
    get('status').textContent = error.message + ' Clear markers to try again.';
  }
}
function useFrame(title) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  get('title').textContent = title;
  points = [];
  draw();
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
  if (points.length === 3) return;
  const rect = canvas.getBoundingClientRect();
  points.push({x:(e.clientX-rect.left)*canvas.width/rect.width, y:(e.clientY-rect.top)*canvas.height/rect.height});
  draw();
};
get('sample').onclick = () => { video.pause(); sample(); };
get('reset').onclick = () => { points = []; draw(); };
get('clip').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(file);
  video.src = videoUrl;
  get('player').hidden = false;
};
video.onerror = () => { get('status').textContent = 'This video could not be opened. Choose a browser-compatible video or use the practice diagram.'; };
get('capture').onclick = () => {
  if (video.readyState < 2 || video.seeking) {
    get('status').textContent = 'Wait until the video frame is visible, then try again.';
    return;
  }
  video.pause();
  frame.width = video.videoWidth;
  frame.height = video.videoHeight;
  brush.drawImage(video,0,0);
  useFrame('Your squat frame');
};
sample();
