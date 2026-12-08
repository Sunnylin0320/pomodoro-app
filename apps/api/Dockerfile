# The API as a container image, for AWS Lambda and for running anywhere else.
#
# Build from the repository root, because the API needs packages/shared and
# the root package-lock.json:
#   docker build -f apps/api/Dockerfile -t pomodoro-api .
#
# Node.js runs the .ts files directly, so there is no build step: the image
# runs the same source files as `npm run dev:api`.

# Images come from the AWS mirror of Docker Hub's official images, which has
# no Docker Hub pull limits.
ARG NODE_IMAGE=public.ecr.aws/docker/library/node:26-slim

# ---- Stage 1: install the API's production dependencies ----
FROM ${NODE_IMAGE} AS deps
WORKDIR /app

# Only the package files first. Docker caches each step, so this slow step runs
# again only when the dependencies change, not on every code change.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/

# --omit=dev leaves out test and build tools (Vitest, drizzle-kit, TypeScript).
RUN npm ci --omit=dev --workspace @pomodoro/api --no-audit --no-fund

# ---- Stage 2: the image that runs ----
# A fresh image: npm's cache and the install steps above are left behind.
FROM ${NODE_IMAGE}

# Lambda Web Adapter. On Lambda, it turns each Lambda event into an ordinary
# HTTP request to the Express server, and the response back into a Lambda
# result. Lambda starts everything in /opt/extensions next to the app.
# Outside Lambda nothing starts it, so the image runs as a plain web server.
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.1.0 /lambda-adapter /opt/extensions/lambda-adapter

ENV NODE_ENV=production
# The adapter sends requests to this port, and the API listens on it.
ENV PORT=8080
# Before sending traffic, the adapter waits until the server answers on this
# path. Any status below 500 counts as ready, so the 404 from "/" is enough:
# it only means Express is listening. /api/health is not used here, because a
# slow database would then keep the whole API from starting.
ENV AWS_LWA_READINESS_CHECK_PATH=/

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY packages/shared ./packages/shared
COPY apps/api/package.json apps/api/
COPY apps/api/src apps/api/src

# Run as the image's unprivileged "node" user, not root.
USER node
EXPOSE 8080
CMD ["node", "apps/api/src/server.ts"]
