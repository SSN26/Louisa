FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY packages/shared ./packages/shared
COPY services/core-api ./services/core-api
RUN npm --workspace=packages/shared ci --ignore-scripts || npm install --workspace=packages/shared
RUN npm --workspace=services/core-api ci --ignore-scripts || npm install --workspace=services/core-api
RUN npm --workspace=packages/shared run build
RUN npx --workspace=services/core-api prisma generate
RUN npm --workspace=services/core-api run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/services/core-api/dist ./services/core-api/dist
COPY --from=builder /app/services/core-api/prisma ./services/core-api/prisma
COPY --from=builder /app/services/core-api/package.json ./services/core-api/package.json
EXPOSE 4000
CMD ["node", "services/core-api/dist/main.js"]
