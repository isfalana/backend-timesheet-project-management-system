FROM node:24-alpine

WORKDIR /app

# Install production dependencies first for optimal layer caching
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source and migration config
COPY .sequelizerc ./
COPY src ./src
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Normalize line endings and ensure uploads directory is writable by non-root node user
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh \
  && chmod +x /app/docker-entrypoint.sh \
  && mkdir -p /app/uploads \
  && chown -R node:node /app

USER node

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + (process.env.API_PREFIX || '/api/v1') + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "src/server.js"]
