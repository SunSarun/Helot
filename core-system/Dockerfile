FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SHALOM_DB_MODE=production \
    SHALOM_DB_PATH=/app/storage/shalom_crm.db

WORKDIR /app/core-system

COPY core-system/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY core-system/ ./
COPY database/schema/ /app/database/schema/
COPY database/seeds/ /app/database/seeds/

RUN adduser --disabled-password --gecos "" appuser \
    && install -d -o appuser -g appuser /app/storage
USER appuser

EXPOSE 5000
HEALTHCHECK --interval=20s --timeout=4s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/api/health', timeout=3).close()"]

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "api.server:app"]
