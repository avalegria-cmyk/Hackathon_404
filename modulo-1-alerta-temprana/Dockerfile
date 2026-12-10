# Microservicio del módulo 1: FastAPI que calcula el riesgo de crecida por cuenca con datos en tiempo real
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=4001 CAPAS_DIR=/app/capas
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY servicio ./servicio
COPY capas ./capas
# El proceso corre sin root
RUN useradd --system --uid 10001 alertas
USER alertas
EXPOSE 4001
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://localhost:{os.environ[\"PORT\"]}/api/alertas/salud', timeout=2)"
CMD ["sh", "-c", "exec uvicorn servicio.servidor:app --host 0.0.0.0 --port ${PORT}"]
