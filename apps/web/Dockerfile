FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web
RUN npm --workspace=packages/shared ci --ignore-scripts || npm install --workspace=packages/shared
RUN npm --workspace=apps/web ci --ignore-scripts || npm install --workspace=apps/web
RUN npm --workspace=packages/shared run build
ARG NEXT_PUBLIC_CORE_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_AI_ENGINE_URL=http://localhost:8000
ENV NEXT_PUBLIC_CORE_API_URL=$NEXT_PUBLIC_CORE_API_URL
ENV NEXT_PUBLIC_AI_ENGINE_URL=$NEXT_PUBLIC_AI_ENGINE_URL
RUN npm --workspace=apps/web run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/web ./apps/web
EXPOSE 3000
CMD ["npm", "--workspace=apps/web", "run", "start"]
