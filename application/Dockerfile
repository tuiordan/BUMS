FROM node:22-alpine AS pose-assets
WORKDIR /pose-assets
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
ADD --chmod=644 --checksum=sha256:59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task ./

FROM node:22-alpine AS base
WORKDIR /app
COPY analysis.mjs pose-landmarks.mjs squat-measurements.mjs squat-feedback.mjs ./
USER node

FROM base AS tests
COPY analysis.test.mjs pose-landmarks.test.mjs squat-measurements.test.mjs squat-feedback.test.mjs ./
CMD ["node", "--test", "analysis.test.mjs", "pose-landmarks.test.mjs", "squat-measurements.test.mjs", "squat-feedback.test.mjs"]

FROM base AS app
COPY index.html style.css app.mjs pose.mjs server.mjs ./
COPY mediapipe-LICENSE.txt ./vendor/mediapipe/LICENSE.txt
COPY --from=pose-assets /pose-assets/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs ./vendor/mediapipe/
COPY --from=pose-assets /pose-assets/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.* ./vendor/mediapipe/wasm/
COPY --from=pose-assets /pose-assets/pose_landmarker_lite.task ./vendor/mediapipe/
EXPOSE 8080
CMD ["node", "server.mjs"]
