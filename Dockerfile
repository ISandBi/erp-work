# Imagen de producción: compila el frontend y sirve todo desde el backend en el puerto 3000

FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS dependencias
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencias /app/backend/node_modules backend/node_modules
COPY backend/ backend/
COPY --from=frontend /app/frontend/dist frontend/dist
# El proceso no corre como root
USER node
WORKDIR /app/backend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/salud || exit 1
CMD ["node", "src/index.js"]
