# Build context: repository root
FROM node:22-alpine AS build
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build \
 && mkdir -p dist/docs-assets \
 && cp node_modules/swagger-ui-dist/swagger-ui.css node_modules/swagger-ui-dist/swagger-ui-bundle.js dist/docs-assets/ \
 && cp docs-assets/init.js dist/docs-assets/

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY infrastructure/nginx/common-security-headers.conf /etc/nginx/snippets/common-security-headers.conf
COPY infrastructure/nginx/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
