FROM python:3.11-slim
WORKDIR /app
# System libs for the CV pipeline (opencv/mediapipe): OpenGL + glib runtime.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libgles2 libegl1 libglib2.0-0 ffmpeg \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN pip install --no-cache-dir --no-deps rtmlib==0.0.15 && pip install --no-cache-dir tqdm
COPY app ./app
COPY tests ./tests
# Run unprivileged. The entrypoint starts as root only to chown the mounted
# media volume (Docker leaves a pre-existing volume root-owned, so doing this
# at build time would break every deployment that already has one), then drops
# to appuser for the server process itself.
RUN useradd -m -u 10001 appuser && mkdir -p /app/videos && chown -R appuser:appuser /app
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh
EXPOSE 5000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "5000"]
