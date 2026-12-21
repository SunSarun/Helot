# Fonts for invoice and receipt PDFs: Noto Sans (Latin), Noto Sans Khmer, and Droid Sans
# Fallback for Chinese names. Only these five files reach the API image.
FROM python:3.12-slim AS pdf-fonts
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-noto-core fonts-droid-fallback \
    && rm -rf /var/lib/apt/lists/*

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Pango lays out text (including Khmer) for WeasyPrint, which turns invoices and receipts into PDFs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=pdf-fonts \
    /usr/share/fonts/truetype/noto/NotoSans-Regular.ttf \
    /usr/share/fonts/truetype/noto/NotoSans-Bold.ttf \
    /usr/share/fonts/truetype/noto/NotoSansKhmer-Regular.ttf \
    /usr/share/fonts/truetype/noto/NotoSansKhmer-Bold.ttf \
    /usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf \
    /usr/local/share/fonts/helot/
RUN fc-cache -f

WORKDIR /app/core-system

COPY core-system/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY core-system/ ./
COPY database/schema/ /app/database/schema/

RUN adduser --disabled-password --gecos "" appuser \
    && install -d -m 0700 -o appuser -g appuser /app/secrets /app/data
USER appuser

ARG HELOT_VERSION=0.1.0
LABEL org.opencontainers.image.title="Helot CRM API" \
      org.opencontainers.image.version="${HELOT_VERSION}"

EXPOSE 5000
HEALTHCHECK --interval=20s --timeout=4s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/api/health', timeout=3).close()"]

# Threads keep the API responsive while large files stream; the timeout covers 1 GB uploads.
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--threads", "8", "--timeout", "300", "api.server:app"]
