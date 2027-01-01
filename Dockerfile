FROM oven/bun:1.4.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY src ./src
RUN bun build ./src/server.ts --target bun --production --outdir dist

FROM oven/bun:1.4.5-alpine
WORKDIR /app
COPY --from=build /app/dist ./
# There is no /data in the image: without the volume the server does not start, and no link gets lost.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATABASE=/data/polyphony.db
USER 1000:1000
EXPOSE 8080
CMD ["bun", "server.js"]
