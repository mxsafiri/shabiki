# Stadium Rush match server. Build from the repo root:  docker build -f realtime/Dockerfile .
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY api/_lib ./api/_lib
COPY games/stadium-rush/package.json ./games/stadium-rush/package.json
COPY games/stadium-rush/js/sim ./games/stadium-rush/js/sim
COPY realtime ./realtime
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "realtime/server.js"]
