FROM python:3.12-slim

# Prevent .pyc files and buffer stdout/stderr for real-time container logs
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install Python dependencies first so Docker caches this layer
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Run as a non-root user for better container security
RUN adduser --disabled-password --gecos "" appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 5000

# Use Gunicorn instead of Flask's dev server for container runs
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "app:app"]
