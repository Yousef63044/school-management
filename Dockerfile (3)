FROM node:22-slim

WORKDIR /app

# تثبيت الاعتماديات أولًا للاستفادة من طبقات التخزين المؤقت
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/app/data/school.db

RUN mkdir -p /app/data
VOLUME ["/app/data"]
EXPOSE 3000

CMD ["node", "src/server.js"]
