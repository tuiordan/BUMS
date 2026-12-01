import { FilesetResolver, PoseLandmarker } from '/vendor/mediapipe/vision_bundle.mjs';

let detector;

async function loadDetector() {
  const vision = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm', true);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: '/vendor/mediapipe/pose_landmarker_lite.task',
      delegate: 'CPU'
    },
    runningMode: 'IMAGE',
    numPoses: 1
  });
}

self.onmessage = async ({ data: { id, image } }) => {
  try {
    detector ??= await loadDetector();
    self.postMessage({ id, state: 'detecting' });
    const { landmarks } = detector.detect(image);
    self.postMessage({ id, state: 'complete', pose: landmarks[0] });
  } catch {
    self.postMessage({ id, state: detector ? 'detection-failed' : 'model-unavailable' });
  } finally {
    image.close();
  }
};
