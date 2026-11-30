FROM node:22-alpine AS base
WORKDIR /app
COPY analysis.mjs ./
USER node

FROM base AS tests
COPY analysis.test.mjs ./
CMD ["node", "--test", "analysis.test.mjs"]

FROM base AS app
COPY index.html style.css app.mjs server.mjs ./
EXPOSE 8080
CMD ["node", "server.mjs"]
