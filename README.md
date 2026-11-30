# RepRight | Squat review prototype

Team BUMS · CS400 · Software Engineering Assignment 3

RepRight measures one squat frame from three manually placed landmarks. Select a video on your device or use the built-in practice diagram. The browser draws the joint overlay and reports the interior knee angle and the hip's vertical position relative to the knee. The result describes that frame and depends on camera angle and marker placement. Video stays on the device.

## Run from a fresh checkout

Start Docker Desktop or Docker Engine with Compose v2. Once the Part 2 pull request is merged, clone the repository and enter its root folder. The first build downloads the Node base image.

```sh
git clone https://github.com/tuiordan/BUMS.git
cd BUMS
```

If you already have the Part 2 files, open a terminal in the folder containing `compose.yaml`. Start the app:

```sh
docker compose up --build -d app
```

Open http://localhost:8080 in a browser.

## Walk through the prototype

1. On the practice diagram, click the centers of the three white dots in order: hip, knee, ankle. The green overlay follows your clicks. Expect approximately 90 degrees. Small changes in marker placement can change the reported angle or relative height.
2. Click **Clear markers** and repeat or choose a browser-compatible video from your device. Use the video controls to pause on a side view at the bottom of a squat. Click **Use current frame**.
3. Click the same three joints on the same visible leg. Read the result and compare it with the overlay. Capture another frame to review a different moment.

## Run the unit tests

From the same root folder run:

```sh
docker compose run --build --rm tests
```

Compose starts a separate one-off container running Node's test runner. The app can stay open during testing. Expect two passing tests: a known right angle with level hip and knee, and a rejected zero-length segment. Both call the measurement function used by the interface. The test container exits and is removed automatically.

Stop the application:

```sh
docker compose down
```

## Relationship to Part 1

The proposed Android app extracts pose landmarks on device and sends them to an analysis service. This prototype exercises the landmark-to-feedback step in a browser using manual landmarks and JavaScript. Node serves the interface from Docker. Automated pose detection, account history, cloud storage, and backend services remain part of the wider design.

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

The RepRight Part 2 GitHub Actions check builds and opens the app, then runs the two unit tests in the separate test container on pushes and pull requests.
