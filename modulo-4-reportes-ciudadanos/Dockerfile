# Microservicio del módulo 4: FastAPI + el Modelo 2 (Random Forest de scikit-learn)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=4004 \
    MODELO_DIR=/app/modelo-2 DB_PATH=/app/datos/reportes.db
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY servicio ./servicio
COPY modelo-2 ./modelo-2
# Los reportes viven en un volumen; el proceso corre sin root
RUN useradd --system --uid 10001 reportes && mkdir -p /app/datos && chown reportes /app/datos
USER reportes
EXPOSE 4004
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://localhost:{os.environ[\"PORT\"]}/api/reportes/salud', timeout=2)"
CMD ["sh", "-c", "exec uvicorn servicio.servidor:app --host 0.0.0.0 --port ${PORT}"]
