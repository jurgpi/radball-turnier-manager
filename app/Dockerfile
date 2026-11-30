# Radball Turniermanager – Container für Azure Container Apps (und jeden anderen Docker-Host).
# Bauen:   docker build -t radball-turniermanager ./app
# Starten: docker run -p 3000:3000 -e DATABASE_URL=postgres://… radball-turniermanager

FROM node:24-alpine AS build
WORKDIR /app
# Commit für die Versionsanzeige (von GitHub Actions übergeben; im Container gibt es kein Git)
ARG GIT_COMMIT=""
ENV GIT_COMMIT=$GIT_COMMIT
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 SEED_DEMO=0
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "build"]
