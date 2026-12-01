# RepRight

**Final SEA 3 submission · CS400 Software Design and Development**

Team BUMS — Sam Safly (project manager), Tudor Iordan, and Ezekiel Opie.

RepRight is a browser-based squat review tool. Choose a local video, pause at the bottom of a squat, and capture one frame for joint measurements and personalized technique feedback. The final project version is on `main`.

## Run and test with Docker

Start Docker Desktop or Docker Engine with Docker Compose v2. The first build needs internet access to download the Node.js image, pinned MediaPipe SDK, and pose model. Once built, the app can analyze frames offline.

```sh
git clone --branch main https://github.com/tuiordan/BUMS.git
cd BUMS
docker compose up --build -d app
```

Open [http://localhost:8080](http://localhost:8080) in a recent Chrome or Edge browser with WebAssembly and WebGL 2 support. To start a previously built image offline, run `docker compose up -d app`.

From the same directory, run the unit tests in a separate container. The app can stay open during testing.

```sh
docker compose run --build --rm tests
```

Expect **32 passing tests** covering geometry, landmark validation, view settings, and feedback rules. GitHub Actions runs the suite and checks that the app serves the homepage and pose assets. [Workflow](.github/workflows/part2.yml)

Stop the app with `docker compose down`.

## Prototype walkthrough

1. On the **Practice diagram**, click the white dots in hip, knee, ankle order. The cards should show about **90°**, **Level with knee**, and **0%** estimated depth. Use **Clear markers** to start again.
2. Choose a local squat video. Select bodyweight, goblet, barbell back, or barbell front squat and choose the camera view. For measurements, use a level **Side view** with the shoulder, hip, knee, and ankle visible on the same side. Pause at the bottom of the squat and click **Use current frame**.
3. Check the automatic skeleton, including visible heel and forefoot landmarks, and the highlighted measurement side. Read the knee and hip angles, torso inclination, estimated depth, and relative hip position. The cards explain unavailable measurements. **Technique Feedback** interprets the results for the selected variation and shows one **Main Recommendation** when a change is warranted.
4. Click **Mark manually** to place the same three markers on the captured frame. Use **Add shoulder** to measure hip angle and torso inclination. Manual marking is also the fallback when automatic detection fails. Change the variation or view to update the review from the existing landmarks. **Front view** and **45° view** retain the overlay and marking controls.

## Implementation and limits

The prototype uses HTML, CSS, JavaScript, and Canvas. Node.js 22 serves the app from Docker Compose. A browser worker runs MediaPipe Pose Landmarker Lite with WebAssembly, and JavaScript calculates the measurements and feedback. Video and landmark data stay in the browser.

RepRight measures one person in one captured frame. The camera view comes from the user's selection, and measurements and technique feedback are available for side views. The angles describe a 2D projection and depend on camera placement, lighting, visibility, and marker placement. Estimated depth is the vertical hip–knee gap as a percentage of projected thigh length. Feedback assumes the deepest frame and a goal of approximately parallel or deeper. The configurable thresholds are provisional coaching cues. [Feedback rules](application/squat-feedback.mjs)

The **proposed production architecture** calls for a native Android client with on-device pose detection, a Java Spring Boot REST API and Analysis Service, and containerized AWS services with MySQL, S3, and RabbitMQ. [Architecture overview](Website/architectural_design/index.html)

## Project deliverables

- **SEA 1** · [Product idea](Website/README.md) · [Product pitch video](Website/videos/repright-pitch.mp4)
- **SEA 2** · [Design artifacts](Website/design_artifacts.html) · [Design walkthrough video](Website/videos/Repright_Design_Artifacts.mp4)
- **SEA 3 design** · [Layered model](Website/architectural_design/layered_architecture.html) · [Component interactions](Website/architectural_design/component_interactions.html) · [Design principles](Website/architectural_design/design_principles.html) · [Distribution architecture](Website/architectural_design/distribution_architecture.html) · [Containerization](Website/architectural_design/containerization.html) · [Technology choices](Website/architectural_design/technology_choices.html)

## Third-party licensing

MediaPipe Tasks Vision 1.2.3 and the Pose Landmarker Lite float16 v1 model are licensed under Apache 2.0. The Docker build pins the SDK and verifies the model checksum. [MediaPipe SDK](https://github.com/google-ai-edge/mediapipe) · [Model card](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) · [Bundled Apache 2.0 license](application/mediapipe-LICENSE.txt)
