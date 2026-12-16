FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y curl wget && rm -rf /var/lib/apt/lists/*

RUN npm config set fetch-retries 10
RUN npm config set fetch-retry-mintimeout 20000
RUN npm config set fetch-retry-maxtimeout 120000
RUN npm config set fetch-retry-factor 2
RUN npm config set fetch-timeout 600000
RUN npm config set registry https://registry.npmjs.org/

COPY package.json package-lock.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund --loglevel=error

COPY . .
RUN mkdir -p /app/seed_data && cp -r /app/data/* /app/seed_data/
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
ENV AFYACONNECT_DATA_DIR=/app/data
VOLUME ["/app/data"]
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT:-8080}/health || exit 1
CMD ["npm","start"]
