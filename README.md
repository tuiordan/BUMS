# RepRight | Squat review prototype

Team BUMS · CS400 · Software Engineering Assignment 3

RepRight reviews one squat frame at a time. Choose a local video, select a squat variation and camera view, and capture a frame. The browser detects landmarks and draws a skeleton. Side-view frames can show knee angle, hip angle, torso inclination, estimated squat depth, and relative hip position. You can also mark the joints on the video frame or practice diagram. Video and landmarks stay in the browser.

## Run from a fresh checkout

Start Docker Desktop or Docker Engine with Docker Compose v2.

The first build requires an internet connection to download the Node base image, the pinned MediaPipe browser SDK, and the Pose Landmarker Lite model. All required dependencies and model assets are packaged inside Docker. No additional software dependencies need to be installed on the host machine.

Clone the repository and enter its root folder:

```sh
git clone https://github.com/tuiordan/BUMS.git
cd BUMS
```

If your current checkout contains the feature you want to review, build from that checkout. To run the latest merged version, update your local main branch:

```sh
git switch main
git pull origin main
```

From the root folder containing `compose.yaml`, build and start the application:

```sh
docker compose up --build -d app
```

Open [http://localhost:8080](http://localhost:8080) in your browser.

A recent version of Google Chrome or Microsoft Edge with WebAssembly and WebGL 2 support is recommended for automatic pose detection. Manual landmark selection remains available if automatic detection cannot run.

Once the Docker image has been built, the application can analyze video frames without an internet connection.

To start a previously built image while offline, run:

```sh
docker compose up -d app
```

## Walk through the prototype

1. On the practice diagram, click the centers of the three white dots in hip, knee, ankle order. Expect approximately **90°**, **Level with knee**, and **0%** depth. Click **Clear markers** to start again.
2. Choose a browser-compatible video. Select bodyweight, goblet, barbell back, or barbell front squat, and choose side, front, or 45° view. Camera view is based solely on your selection. A level side view with one person's shoulder, hip, knee, and ankle in frame works best for measurements.
3. Pause the video and click **Use current frame**. The first capture loads the model and shows a spinner. RepRight draws detected joints, including visible heels and forefeet, and highlights the measured side when measurements are available. Try a standing frame and a frame near the bottom of the squat.
4. Change the exercise or camera selection with a frame captured. The review updates from the existing points. **Front view** and **45° view** show the overlay and marking controls. Select **Side view** to see the measurement cards.
5. Click **Mark manually** and mark the hip, knee, and ankle on one visible side. The three marks are enough for the original measurements and depth. Click **Add shoulder** and mark the shoulder on that side to add hip angle and torso inclination. **Clear markers** resets all marks. Seek and capture again to run automatic detection on a new frame.
6. Try an empty or cropped frame. Each side-view card reports why its measurement is unavailable. If automatic detection fails or cannot find enough usable joints for side-view measurements, RepRight opens manual marking on the same frame. **Use practice diagram** returns to the sample and preserves your video settings.

## What the measurements mean

- **Knee angle** is the interior hip–knee–ankle angle. **Relative hip position** compares the two landmarks' vertical positions in the frame.
- **Hip angle** is the projected interior shoulder–hip–knee angle. A straight configuration reads 180°.
- **Torso inclination** measures the shoulder–hip line relative to image vertical. Upright is 0° and horizontal is 90°. A shoulder below the hip makes this reading unavailable.
- **Estimated squat depth** is the hip–knee vertical gap divided by the projected thigh length. It is expressed as a percentage above or below the knee. Equal landmark heights display 0%. A nonzero gap smaller than 0.1% preserves the direction with a **<0.1% above** or **<0.1% below** reading.

Measurements use original frame pixels and describe one person's projected pose in one frame. Camera tilt, viewing angle, perspective, occlusion, and landmark placement can affect the values. MediaPipe visibility filters unclear points and does not quantify measurement accuracy. The same side-view geometry applies to all four squat variations. The depth estimate uses projected landmark centers and provides a descriptive comparison for the captured frame.

## Technique Feedback

Capture the deepest point of your squat from the side to get **Technique Feedback** below the measurement cards. Green marks a favorable observation, amber suggests a change worth trying, blue describes the frame, and gray marks an unavailable measurement. Unclear landmarks get one short setup or marking cue.

Feedback updates when you change the squat variation or mark joints. Front and 45° views retain the overlay and manual controls. The deepest-point assumption applies to the captured frame, and the estimates depend on the camera and landmarks.

The [feedback module](application/squat-feedback.mjs) keeps configurable, provisional coaching heuristics in `coachingHeuristics`. Knee and hip flexion are described as shallow below 60°, moderate from 60° to under 110°, and deep from 110°. These bands describe bend from straight. A goblet or barbell front squat can get an upright-chest cue at 40° or more from image vertical when the measured knee shows at least moderate bend. Bodyweight and back squat torso observations stay neutral across measured angles. Treat the cutoffs as prompts to review a projected frame.

## Run the unit tests

From the same root folder run:

```sh
docker compose run --build --rm tests
```

Compose starts a separate one-off container running Node's test runner. The app can stay open during testing. Expect 30 passing tests. The original 21 tests cover frame geometry, landmark validation, same-side selection, and view settings. Nine feedback tests cover the observed angles and depth, exercise-specific cues, incomplete landmarks, and restrictions by camera view. The tests use synthetic inputs and run independently of the browser model. The test container exits and is removed automatically.

Stop the application:

```sh
docker compose down
```

## Relationship to Part 1

The proposed Android app extracts pose landmarks on device and sends them to an analysis service. This prototype implements local detection in the browser and passes the detected or manually marked joints to a JavaScript measurement module. Node serves the interface and model assets from Docker. The separate analysis API is a later phase.

The prototype uses MediaPipe Tasks Vision 1.2.3 and the Pose Landmarker Lite float16 v1 model. Both are Apache 2.0 licensed. The Dockerfile pins and verifies the model downloaded from Google. [MediaPipe SDK](https://github.com/google-ai-edge/mediapipe) · [Pose Landmarker Lite model card](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) · [Apache 2.0 license](application/mediapipe-LICENSE.txt)

## Team workflow

Each teammate creates a branch for their own work. Start from the current team branch, then run the following commands, substituting your branch name, the files you changed and your actual journal details.

```sh
git switch -c feature/your-change
# Make and check your change before staging it.
git add --patch
# For a new file, use git add followed by its path.
git commit -m "YYYY-MM-DD | Your name | What you changed and verified | Actual time spent"
git push -u origin HEAD
```

On GitHub, open a pull request from your branch into `main`. Describe your change and the command you ran to check it. Have a teammate review and merge it, retaining the journal entries in the merged history. After merging, a teammate can follow the fresh-checkout steps above and run the test container.

The RepRight Part 2 GitHub Actions check builds the app, verifies the homepage and locally served modules and pose assets, and runs the full unit test suite in the separate test container on pushes and pull requests.
