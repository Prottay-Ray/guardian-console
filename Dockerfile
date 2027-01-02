# The result is the same for every architecture, so this runs on the one of the computer that builds.
FROM --platform=$BUILDPLATFORM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Only a release has it. The console names it in the configuration of the SDK.
ARG VERSION
RUN if [ -n "$VERSION" ]; then npm pkg set version="$VERSION"; fi && pnpm build

FROM nginx:alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
LABEL org.opencontainers.image.title="guardian-console" \
      org.opencontainers.image.description="Web console of Guardian" \
      org.opencontainers.image.source="https://github.com/Prottay-Ray/guardian-console" \
      org.opencontainers.image.licenses="Apache-2.0"
# Alpine fixes its packages more often than nginx builds its image. For the other architecture this needs emulation.
RUN apk upgrade --no-cache
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/server-address.envsh /docker-entrypoint.d/16-server-address.envsh
COPY docker/trusted-proxies.sh /docker-entrypoint.d/40-trusted-proxies.sh
COPY docker/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
ENV GUARDIAN_SERVER_URL=http://guardian-server:8080 GUARDIAN_PUBLIC_SCHEME=https \
    NGINX_ENVSUBST_OUTPUT_DIR=/tmp NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
# A number, so that Kubernetes can check that it is not root.
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["wget", "--quiet", "--spider", "http://127.0.0.1:8080/healthz"]
