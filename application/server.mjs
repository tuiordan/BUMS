import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/analysis.mjs', ['analysis.mjs', 'text/javascript']],
  ['/squat-measurements.mjs', ['squat-measurements.mjs', 'text/javascript']],
  ['/squat-feedback.mjs', ['squat-feedback.mjs', 'text/javascript']],
  ['/pose.mjs', ['pose.mjs', 'text/javascript']],
  ['/pose-landmarks.mjs', ['pose-landmarks.mjs', 'text/javascript']],
  ['/vendor/mediapipe/LICENSE.txt', ['vendor/mediapipe/LICENSE.txt', 'text/plain']],
  ['/vendor/mediapipe/vision_bundle.mjs', ['vendor/mediapipe/vision_bundle.mjs', 'text/javascript']],
  ['/vendor/mediapipe/wasm/vision_wasm_module_internal.js', ['vendor/mediapipe/wasm/vision_wasm_module_internal.js', 'text/javascript']],
  ['/vendor/mediapipe/wasm/vision_wasm_module_internal.wasm', ['vendor/mediapipe/wasm/vision_wasm_module_internal.wasm', 'application/wasm']],
  ['/vendor/mediapipe/pose_landmarker_lite.task', ['vendor/mediapipe/pose_landmarker_lite.task', 'application/octet-stream']]
]);
createServer(async (req, res) => {
  const page = pages.get(req.url);
  if (!page) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(page[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': page[1] }).end(data);
  } catch {
    res.writeHead(500).end('Could not load page.');
  }
}).listen(8080, '0.0.0.0');
