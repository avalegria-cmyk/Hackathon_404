# Etapa 1: construcción
FROM node:26-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Etapa 2: Nginx sin root. Sirve la interfaz y reenvía cada /api/... a su microservicio
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 8080
# Usuario sin privilegios de la imagen nginx-unprivileged
USER 101
CMD ["nginx", "-g", "daemon off;"]
