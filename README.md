# RepRight | Squat review prototype

Team BUMS · CS400 · Software Engineering Assignment 3

RepRight reviews one squat frame at a time. Choose a video from your device to detect body landmarks automatically, or mark the hip, knee and ankle yourself on the video frame or practice diagram. The browser draws the joint overlay and reports the interior knee angle and the hip's vertical position relative to the knee. The result depends on camera angle and landmark placement. Video and landmarks stay in the browser.

## Run from a fresh checkout

Start Docker Desktop or Docker Engine with Docker Compose v2.

The first build requires an internet connection to download the Node base image, the pinned MediaPipe browser SDK, and the Pose Landmarker Lite model. All required dependencies and model assets are packaged inside Docker. No additional software dependencies need to be installed on the host machine.

Clone the repository and enter its root folder:

```sh
git clone https://github.com/tuiordan/BUMS.git
cd BUMS
```

If you already have the repository cloned, update your local main branch:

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

1. On the practice diagram, click the centers of the three white dots in hip, knee, ankle order. Expect approximately 90 degrees with the hip level with the knee. Click **Clear markers** to start again.
2. Choose a browser-compatible video from your device. A clip with one person and a clear side view of the shoulder, hip, knee and ankle works best. Pause near the bottom of the squat and click **Use current frame**.
3. Wait for automatic detection. The first capture loads the model and shows a spinner and status text. A successful result overlays visible joints and highlights the leg used for the measurements. Resize the window to check that the skeleton follows the frame.
4. Click **Mark manually** to use the same frame with your own points. Mark the hip, knee and ankle on one visible leg. **Clear markers** restarts manual marking. Seek to another moment and click **Use current frame** again to return to automatic detection for the new frame.
5. Try a frame without a person in it. If the detector finds no person, cannot see enough joints, or cannot run, the app explains what happened and opens manual mode on that frame. **Use practice diagram** returns to the sample at any time.

Automatic detection estimates a single person's pose in one frame. Occlusion, cropping, poor lighting and camera angle can affect joint placement and the measurements. The visibility threshold is a prototype setting.

## Run the unit tests

From the same root folder run:

```sh
docker compose run --build --rm tests
```

Compose starts a separate one-off container running Node's test runner. The app can stay open during testing. Expect six passing tests. The original two geometry tests cover a right angle with level hip and knee and rejection of a zero-length segment. Four landmark-selection tests cover coordinate conversion on a non-square frame, selecting the better-visible leg, rejecting low-visibility and mixed-side input, and omitting missing, invalid or out-of-frame joints. The tests use synthetic coordinates and run independently of the browser model. The test container exits and is removed automatically.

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

The RepRight Part 2 GitHub Actions check builds the app, verifies the homepage and the locally served pose assets, and runs the six unit tests in the separate test container on pushes and pull requests.
