FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# System dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libgomp1 \
        curl && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies first
COPY requirements.txt .

RUN pip install --no-cache-dir \
    -r requirements.txt

# Copy application code
COPY rag_backend.py .
COPY agent.py .
COPY api.py .

# Runtime directories.
# Large corpus/index files will be mounted separately.
RUN mkdir -p \
    /app/data \
    /app/indexes \
    /app/results

ENV RAG_BASE_DIR=/app
ENV RAG_DATA_DIR=/app/data
ENV RAG_INDEX_DIR=/app/indexes
ENV RAG_RESULTS_DIR=/app/results

EXPOSE 8000

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]