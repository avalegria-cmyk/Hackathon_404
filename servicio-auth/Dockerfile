# Node 26 trae node:sqlite y fetch; el servicio no tiene dependencias externas
FROM node:26-alpine
ENV NODE_ENV=production PORT=4000 DB_PATH=/app/datos/usuarios.db
WORKDIR /app
COPY package.json ./
COPY src ./src
# La base SQLite vive en un volumen; el proceso corre sin root
RUN mkdir -p /app/datos && chown node:node /app/datos
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:4000/api/auth/salud').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.js"]
