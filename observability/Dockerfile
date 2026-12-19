# Build context: repository root
FROM node:22-alpine AS build
WORKDIR /src
COPY observability/dashboard/package.json observability/dashboard/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY observability/dashboard/ ./
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY infrastructure/nginx/common-security-headers.conf /etc/nginx/snippets/common-security-headers.conf
COPY infrastructure/nginx/observability.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
