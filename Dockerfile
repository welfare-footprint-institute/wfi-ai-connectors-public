# WFI workflows connector (pilot). Prepared for controlled source builds from reviewed main.
# Build stage: compile from the reviewed source in this commit, including src/workflow-pins.json.
FROM node:22-alpine AS build
RUN apk add --no-cache python3
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src ./src
COPY test ./test
COPY scripts ./scripts
COPY releases ./releases
# Mandatory build checks complement (not merely rely on) Railway Wait for CI.
RUN npm run typecheck && npm test \
    && python3 -m unittest discover -s test -p 'test_*.py'
RUN python3 scripts/build-pilot-catalogue.py \
    --manifest releases/workflow-pilot-2026-12-07.3.json \
    --manifest releases/workflow-pilot-2026-12-10.2.json --manifest releases/workflow-pilot-2026-12-15.1.json --active-versions src/active-workflow-versions.json --output /tmp/catalogue.json \
    && cp /tmp/catalogue.json src/deployment-catalogue.json \
    && python3 scripts/build-workflow-delivery.py --output /tmp/delivery.json \
    && cp /tmp/delivery.json src/workflow-delivery-assets.json && npm run build

# Runtime stage: production dependencies and compiled output only.
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json package-lock.json LICENSE.md ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/assessment-http.js"]
