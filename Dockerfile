FROM node:22-alpine

ARG STACKDESK_VERSION=dev
ARG STACKDESK_REVISION=unknown
ARG STACKDESK_CREATED=unknown

LABEL org.opencontainers.image.title="StackDesk" \
  org.opencontainers.image.description="Run, route and manage local development stacks from one dashboard." \
  org.opencontainers.image.source="https://github.com/Glifaus/stackdesk" \
  org.opencontainers.image.licenses="Apache-2.0" \
  org.opencontainers.image.version="${STACKDESK_VERSION}" \
  org.opencontainers.image.revision="${STACKDESK_REVISION}" \
  org.opencontainers.image.created="${STACKDESK_CREATED}"

RUN apk add --no-cache curl docker-cli docker-cli-compose tini

ENV NODE_ENV=production \
  PNPM_HOME=/pnpm \
  PATH=/pnpm:$PATH \
  HOST=0.0.0.0 \
  PORT=7777

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable \
  && corepack prepare pnpm@11.0.8 --activate \
  && pnpm install --prod --frozen-lockfile \
  && pnpm store prune

COPY --chown=node:node _dev ./_dev
COPY --chown=node:node _infra ./_infra
COPY --chown=node:node dev-portal ./dev-portal
COPY --chown=node:node scripts/docker-socket-proxy.mjs ./scripts/docker-socket-proxy.mjs
COPY --chown=node:node devctl stackdesk LICENSE ./

RUN chmod +x /app/devctl /app/stackdesk

USER node
EXPOSE 7777

ENTRYPOINT ["tini", "--"]
CMD ["node", "/app/dev-portal/server.mjs"]
