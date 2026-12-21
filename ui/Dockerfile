FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM nginx:stable-alpine

ENV CRM_API_UPSTREAM=core-system:5000
COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

ARG HELOT_VERSION=0.1.0
LABEL org.opencontainers.image.title="Helot CRM UI" \
      org.opencontainers.image.version="${HELOT_VERSION}"

EXPOSE 80
HEALTHCHECK --interval=20s --timeout=4s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-T", "3", "-O", "/dev/null", "http://127.0.0.1/"]
