FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM nginx:alpine
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
# The start script writes the configuration, and nginx runs without root.
RUN chown -R nginx:nginx /etc/nginx/conf.d /var/cache/nginx \
  && touch /run/nginx.pid && chown nginx:nginx /run/nginx.pid
ENV GUARDIAN_SERVER_URL=http://guardian-server:8080 GUARDIAN_PUBLIC_SCHEME=https
USER nginx
EXPOSE 8080
