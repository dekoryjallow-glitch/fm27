FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY apps ./apps
COPY packages ./packages
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY server ./server
COPY package.json ./
ENV HOST=0.0.0.0 PORT=8080 F9_DB=/data/f9.sqlite
USER node
EXPOSE 8080
CMD ["sh","-ec","test -n \"$F9_BETA_PASSWORD\" && test -n \"$F9_ORIGIN\" || exit 1; exec node server/index.ts"]
