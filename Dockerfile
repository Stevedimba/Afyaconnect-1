FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y curl wget && rm -rf /var/lib/apt/lists/*
RUN npm config set fetch-retry-maxtimeout 60000 && npm config set fetch-retries 5
COPY package*.json ./
RUN npm install --legacy-peer-deps --prefer-offline --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT:-8080}/health || exit 1
CMD ["npm","start"]
