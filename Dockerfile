FROM oven/bun:1.4.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY src ./src
RUN bun build ./src/index.html --outdir dist --minify

FROM joseluisq/static-web-server:2.44.4
COPY --from=build /app/dist /public
ENV SERVER_PORT=8080 \
    SERVER_ROOT=/public \
    SERVER_FALLBACK_PAGE=/public/index.html
EXPOSE 8080
