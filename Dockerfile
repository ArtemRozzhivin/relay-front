# The Node major .nvmrc and CI run, pinned by digest; the tag only names it for people.
ARG NODE_IMAGE=node:24.24.0-alpine3.25@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS source
COPY --chown=node:node . .

FROM source AS dev
# 0.0.0.0 inside the container so the published port reaches it; compose publishes on 127.0.0.1.
CMD ["node_modules/.bin/next", "dev", "--hostname", "0.0.0.0", "--port", "3001"]

FROM source AS build
# NEXT_PUBLIC_* are inlined by the build, and .env* stays out of the build context.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_TEST_JOB_TYPES=false
RUN npm run build \
	&& npm prune --omit=dev \
	&& rm -rf .next/cache

FROM ${NODE_IMAGE} AS prod
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app ./
# The app's user owns only .next, where Next writes its cache; the code stays root's.
RUN chown -R node:node .next
USER node
CMD ["node_modules/.bin/next", "start", "--hostname", "0.0.0.0", "--port", "3001"]
