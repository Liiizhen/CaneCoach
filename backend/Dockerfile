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
EXPOSE 5000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "5000"]
